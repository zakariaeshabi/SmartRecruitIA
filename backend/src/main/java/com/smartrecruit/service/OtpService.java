package com.smartrecruit.service;

import com.smartrecruit.model.OtpChallenge;
import com.smartrecruit.repository.OtpChallengeRepository;
import java.security.SecureRandom;
import java.time.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class OtpService {

  private final OtpChallengeRepository repo;
  private final JavaMailSender mail;
  private final PasswordEncoder encoder;

  @Value("${app.mail.from}")
  private String from;

  private final SecureRandom random = new SecureRandom();

  @Transactional
  public void issue(String email, String purpose) {
    var now = LocalDateTime.now();
    var c = repo
      .findByEmailAndPurpose(email, purpose)
      .orElseGet(OtpChallenge::new);
    if (
      c.getSentAt() != null && c.getSentAt().plusSeconds(60).isAfter(now)
    ) throw Access.error(
      429,
      "Patientez 60 secondes avant de redemander un code."
    );
    String code = String.format("%06d", random.nextInt(1000000));
    c.setEmail(email);
    c.setPurpose(purpose);
    c.setCodeHash(encoder.encode(code));
    c.setAttempts(0);
    c.setSentAt(now);
    c.setExpiresAt(now.plusMinutes(10));
    repo.save(c);
    String title = "RESET".equals(purpose) ? "Réinitialisez votre mot de passe" : purpose.startsWith("EMAIL_") ? "Confirmez votre nouvelle adresse" : "Confirmez votre adresse email";
    String intro = "RESET".equals(purpose) ? "Vous avez demandé la réinitialisation de votre mot de passe SmartRecruit IA." : purpose.startsWith("EMAIL_") ? "Pour sécuriser votre compte, confirmez votre nouvelle adresse email." : "Bienvenue sur SmartRecruit IA. Une dernière étape pour accéder à votre espace de recrutement.";
    if (purpose.startsWith("DELETE_")) {
      title = "Confirmez la suppression de votre compte recruteur";
      intro = "La suppression est définitive. Vos offres seront archivées et vos prochains entretiens annulés. Les candidats garderont leur historique. Saisissez le code uniquement si vous souhaitez supprimer votre compte.";
    } else if (purpose.startsWith("ARCHIVE_")) {
      title = "Confirmez l’archivage de votre compte candidat";
      intro = "L’archivage désactive votre accès à SmartRecruit IA. Votre profil, vos CV et vos candidatures restent dans l’historique. Saisissez le code uniquement si vous souhaitez archiver votre compte.";
    }
    String text = title + "\n\n" + intro + "\n\nVotre code de confirmation : " + code +
      "\nCe code est valable 10 minutes et ne peut être utilisé qu’une seule fois.\n\n" +
      "Saisissez-le dans la page de confirmation SmartRecruit IA. Ne communiquez jamais ce code. Notre équipe ne vous le demandera jamais.\n" +
      "Si vous n’êtes pas à l’origine de cette demande, ignorez cet email.\n\nSmartRecruit IA — Le talent rencontre l’intelligence.";
    send(email, title, intro, text, code);
  }

  void receipt(String email, boolean deleted) {
    String title = deleted ? "Votre compte recruteur a été supprimé" : "Votre compte candidat a été archivé";
    String intro = deleted
      ? "Nous avons supprimé définitivement votre compte recruteur et fermé toutes vos sessions. Vos offres ont été archivées et vos prochains entretiens annulés. L’historique des candidatures reste disponible pour les candidats concernés."
      : "Nous avons archivé votre compte candidat et fermé toutes vos sessions. Votre accès est désactivé. Votre profil, vos CV et l’historique de vos candidatures sont conservés. Les dossiers déjà transmis restent accessibles aux recruteurs concernés.";
    String text = title + "\n\n" + intro + "\n\nSi vous n’êtes pas à l’origine de cette opération, contactez immédiatement le responsable de la plateforme.\n\nL’équipe SmartRecruit IA";
    send(email, title, intro, text, null);
  }

  private void send(String email, String title, String intro, String text, String code) {
    try {
      String template = code == null ? "mail/receipt.html" : "mail/confirmation.html";
      String html = new ClassPathResource(template).getContentAsString(StandardCharsets.UTF_8)
        .replace("{{TITLE}}", title).replace("{{INTRO}}", intro).replace("{{CODE}}", code == null ? "" : code);
      var message = mail.createMimeMessage();
      var helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
      helper.setFrom(from, "SmartRecruit IA"); helper.setTo(email);
      helper.setSubject("SmartRecruit IA — " + title);
      helper.setText(text, html);
      // Embed the application's mark. No external URL or tracking request is needed.
      helper.addInline("smartrecruit-logo", new ClassPathResource("mail/brand-mark.png"), "image/png");
      mail.send(message);
    } catch (Exception e) {
      throw Access.error(503, "Envoi d’email impossible. Vérifiez la configuration SMTP.");
    }
  }

  @Transactional(noRollbackFor = ResponseStatusException.class)
  public void consume(String email, String purpose, String code) {
    var c = repo
      .findByEmailAndPurpose(email, purpose)
      .orElseThrow(() -> Access.error(400, "Code invalide ou expiré."));
    if (c.getAttempts() >= 5) throw Access.error(
      429,
      "Trop de tentatives. Demandez un nouveau code."
    );
    if (c.getExpiresAt().isBefore(LocalDateTime.now())) throw Access.error(
      400,
      "Code expiré. Demandez un nouveau code."
    );
    c.setAttempts(c.getAttempts() + 1);
    repo.saveAndFlush(c);
    if (
      code == null ||
      !code.matches("\\d{6}") ||
      !encoder.matches(code, c.getCodeHash())
    ) throw Access.error(400, "Code invalide ou expiré.");
    repo.delete(c);
  }
}
