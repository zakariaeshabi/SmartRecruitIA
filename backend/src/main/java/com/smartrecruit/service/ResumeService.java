package com.smartrecruit.service;

import com.smartrecruit.dto.ResumeResponse;
import com.smartrecruit.model.*;
import com.smartrecruit.repository.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class ResumeService {

  private final ResumeRepository repo;
  private final CandidateRepository candidates;
  private final Access access;
  private final TextExtractor extractor;

  @Value("${app.upload.dir}")
  private String uploadDir;

  @Value("${RESUME_DB_STORAGE:false}")
  private boolean databaseStorage;

  public Candidate candidate(Long id) {
    Candidate c = candidates
      .findById(id)
      .orElseThrow(() -> Access.error(404, "Candidat introuvable."));
    User u = access.user();
    if (
      !Objects.equals(c.getOwnerId(), u.getId()) &&
      !(
        u.getRole() == Role.CANDIDATE &&
        c.getOwnerId() == null &&
        Objects.equals(c.getAccountId(), u.getId())
      )
    ) throw Access.error(404, "CV introuvable.");
    return c;
  }

  public ResumeResponse upload(Long id, MultipartFile file) {
    Candidate c = candidate(id);
    String name =
      file.getOriginalFilename() == null ? "cv" : file.getOriginalFilename();
    if (
      file.isEmpty() ||
      file.getSize() > 10 * 1024 * 1024 ||
      !name.toLowerCase(Locale.ROOT).matches(".*\\.(pdf|docx)$")
    ) throw Access.error(400, "Fichier PDF ou DOCX de 10 Mo maximum requis.");
    Path target = null;
    try {
      byte[] bytes = file.getBytes();
      String text = extractor.extract(name, bytes);
      if (text.isBlank()) throw Access.error(
        422,
        "Aucun texte extractible. Utilisez un PDF contenant du texte ou un DOCX."
      );
      if (text.length() > 150000) throw Access.error(
        422,
        "CV trop volumineux en texte."
      );
      String key = UUID.randomUUID() + "_" + name.replaceAll("[^a-zA-Z0-9._-]", "_");
      if (!databaseStorage) {
        Path dir = Path.of(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(dir);
        target = dir.resolve(key);
        Files.write(target, bytes, StandardOpenOption.CREATE_NEW);
      }
      Resume r = Resume.builder()
        .fileName(name)
        .filePath(key)
        .documentBytes(databaseStorage ? bytes : null)
        .extractedText(text)
        .candidate(c)
        .build();
      return response(repo.saveAndFlush(r), id);
    } catch (org.springframework.web.server.ResponseStatusException e) {
      throw e;
    } catch (Exception e) {
      if (target != null) try {
        Files.deleteIfExists(target);
      } catch (IOException ignored) {}
      throw Access.error(
        422,
        "Import impossible. Vérifiez le document PDF ou DOCX."
      );
    }
  }

  public List<ResumeResponse> list(Long id) {
    candidate(id);
    return repo
      .findByCandidateId(id)
      .stream()
      .sorted(Comparator.comparing(Resume::getId))
      .map(r -> response(r, id))
      .toList();
  }

  public Resume authorized(Long id) {
    Resume r = repo
      .findById(id)
      .orElseThrow(() -> Access.error(404, "CV introuvable."));
    candidate(r.getCandidate().getId());
    return r;
  }

  public byte[] download(Long id) {
    Resume r = authorized(id);
    if (r.getDocumentBytes() != null) return r.getDocumentBytes();
    try {
      Path base = Path.of(uploadDir).toAbsolutePath().normalize();
      // Legacy rows contain Windows paths. Resolve the generated filename against
      // the active storage directory so the same CV works in IntelliJ and Docker.
      String stored = Objects.toString(r.getFilePath(), "").replace('\\', '/');
      String name = stored.substring(stored.lastIndexOf('/') + 1);
      if (!name.matches("[0-9a-fA-F-]{36}_[a-zA-Z0-9._-]+"))
        throw Access.error(404, "Référence de fichier CV invalide.");
      Path p = base.resolve(name).normalize();
      if (
        !p.startsWith(base) ||
        !Files.isRegularFile(p) ||
        !p.toRealPath().startsWith(base.toRealPath())
      ) throw Access.error(
        404,
        "Fichier CV introuvable dans le stockage configuré."
      );
      return Files.readAllBytes(p);
    } catch (IOException e) {
      throw Access.error(404, "Fichier CV introuvable.");
    }
  }

  public Map<String, String> profileSuggestions() {
    User user = access.user();
    if (user.getRole() != Role.CANDIDATE) throw Access.error(403, "Accès réservé aux candidats.");
    return candidates.findByAccountIdAndOwnerIdIsNull(user.getId())
      .flatMap(c -> repo.findFirstByCandidateIdOrderByIdDesc(c.getId()))
      .map(r -> CvProfile.suggest(r.getExtractedText(), user.getEmail(), user.getFullName()))
      .orElse(Map.of());
  }

  public Resume latest(Long candidateId) {
    return repo
      .findByCandidateId(candidateId)
      .stream()
      .filter(
        r -> r.getExtractedText() != null && !r.getExtractedText().isBlank()
      )
      .max(Comparator.comparing(Resume::getId))
      .orElseThrow(() ->
        Access.error(400, "Importez un CV avant cette action.")
      );
  }

  private ResumeResponse response(Resume r, Long id) {
    String s = Objects.toString(r.getExtractedText(), "");
    return new ResumeResponse(
      r.getId(),
      id,
      r.getFileName(),
      s.length(),
      s.substring(0, Math.min(s.length(), 300))
    );
  }
}
