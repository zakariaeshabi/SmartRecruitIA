package com.smartrecruit.service;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;

/** Literal suggestions only. The authenticated user decides whether to save them. */
public final class CvProfile {
  private CvProfile() {}

  private static final Pattern EMAIL = Pattern.compile(
    "[\\w.+%-]{1,64}@[\\w.-]{1,190}\\.[a-zA-Z]{2,24}");
  private static final Pattern PHONE = Pattern.compile(
    "(?<![\\d/])(?:\\+\\d{1,3}[ .-]?)?(?:\\(0\\)[ .-]?)?\\d(?:[ .-]?\\d){8,13}(?![\\d/])");
  private static final Pattern JOB = Pattern.compile(
    "^(?:stagiaire|ingenieur|ingenieure|developpeu[rs]e?|developer|technicien(?:ne)?|analyste|"
      + "data (?:scientist|analyst|engineer)|software engineer|full[ -]?stack|designer|"
      + "consultant(?:e)?|chef(?:fe)? de projet|etudiant(?:e)?|administrateur|architecte)\\b.*");
  private static final Set<String> CITIES = Set.of("casablanca", "rabat", "marrakech",
    "tanger", "fes", "agadir", "sale", "meknes", "oujda", "kenitra", "mohammedia",
    "el jadida", "tetouan", "safi", "paris", "lyon", "bruxelles", "montreal");

  private static String fold(String value) {
    return Normalizer.normalize(value, Normalizer.Form.NFD)
      .replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).strip();
  }

  private static String field(String label) {
    return switch (fold(label)) {
      case "nom complet", "nom et prenom", "full name" -> "fullName";
      case "prenom", "first name" -> "firstName";
      case "nom", "nom de famille", "last name" -> "lastName";
      case "intitule", "intitule professionnel", "titre", "poste", "job title", "metier" -> "jobTitle";
      case "ville", "localisation", "location", "city" -> "location";
      case "entreprise", "organisation", "employeur", "company" -> "company";
      case "telephone", "tel", "mobile", "phone", "gsm" -> "phone";
      case "competences", "competences techniques", "skills", "technical skills",
        "technologies", "savoir-faire" -> "skills";
      case "formation", "formations", "parcours academique", "diplomes", "education" -> "education";
      case "experience", "experiences", "experience professionnelle", "experiences professionnelles",
        "work experience", "professional experience", "parcours professionnel" -> "experience";
      case "a propos", "a propos de moi", "profil", "profil professionnel", "resume",
        "presentation", "summary", "objective", "about me", "profile" -> "bio";
      case "interets", "centres d'interet", "loisirs", "references", "certifications",
        "projets", "projets academiques", "langues", "languages", "contact",
        "coordonnees", "email", "e-mail", "adresse", "linkedin", "github" -> "stop";
      default -> "";
    };
  }

  private static void put(Map<String,String> values, String key, String value) {
    int max = switch (key) {
      case "firstName", "lastName" -> 80;
      case "experience", "education" -> 20000;
      case "skills", "bio" -> 10000;
      case "phone" -> 30;
      default -> 160;
    };
    if (!value.isBlank() && value.length() <= max) values.putIfAbsent(key, value);
  }

  public static Map<String,String> suggest(String text, String email, String name) {
    if (text == null || text.isBlank()) return Map.of();
    var values = new LinkedHashMap<String,String>();
    var sections = new LinkedHashMap<String,List<String>>();
    String current = "";
    int n = 0;
    String header = text.substring(0, Math.min(1500, text.length()));
    Matcher mail = EMAIL.matcher(header);
    if (mail.find() && !mail.group().equalsIgnoreCase(email)) return Map.of();
    for (String raw : text.split("\\R")) {
      String line = raw.replace('\u00a0', ' ').strip().replaceFirst("^[•▪●–—*\\s-]+", "");
      if (line.isBlank() || line.length() > 20000) continue;
      ++n;
      String[] pair = line.split("[:：]", 2);
      String key = pair[0].length() <= 55 ? field(pair[0]) : "";
      if (!key.isEmpty()) {
        current = key;
        line = pair.length > 1 ? pair[1].strip() : "";
        if (line.isEmpty()) continue;
      }
      if ("stop".equals(current)) {
        if (n <= 18 && PHONE.matcher(line).matches()) put(values, "phone", line);
        if (n <= 18 && CITIES.contains(fold(line).split(",", 2)[0].strip())) put(values, "location", line);
        continue;
      }
      if (Set.of("education","experience","bio","skills").contains(current)) {
        if (!EMAIL.matcher(line).find()) sections.computeIfAbsent(current, k -> new ArrayList<>()).add(line);
        continue;
      }
      if ("phone".equals(current)) {
        Matcher m = PHONE.matcher(line);
        if (m.find()) put(values, "phone", m.group());
      } else if (!current.isEmpty()) {
        put(values, current, line);
      } else if (n <= 18) {
        for (String part : line.split("[|·]")) {
          part = part.strip();
          String normalized = fold(part);
          if (PHONE.matcher(part).matches()) put(values, "phone", part);
          if (n <= 6 && JOB.matcher(normalized).matches() && !part.contains("@"))
            put(values, "jobTitle", part);
          if (CITIES.contains(normalized.split(",", 2)[0].strip()) && !part.contains("@"))
            put(values, "location", part);
          if (name != null && normalized.equals(fold(name))) put(values, "fullName", part);
        }
      }
      current = "";
    }
    sections.forEach((k,v) -> put(values, k, String.join("skills".equals(k) ? ", " : "\n", v)));
    String[] words = values.getOrDefault("fullName","").strip().split("\\s+");
    if (words.length == 2) {
      boolean reverse = words[0].equals(words[0].toUpperCase(Locale.ROOT))
        && !words[1].equals(words[1].toUpperCase(Locale.ROOT));
      put(values,"firstName",words[reverse ? 1 : 0]);
      put(values,"lastName",words[reverse ? 0 : 1]);
    }
    return values;
  }
}
