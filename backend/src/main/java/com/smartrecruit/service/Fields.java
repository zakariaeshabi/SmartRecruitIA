package com.smartrecruit.service;

import java.util.*;

public final class Fields {

  public static final List<String> STATUSES = List.of(
    "NEW",
    "REVIEWING",
    "SHORTLISTED",
    "INTERVIEW",
    "OFFER_SENT",
    "HIRED",
    "REJECTED",
    "ARCHIVED"
  );
  public static final List<String> SOURCES = List.of(
    "DIRECT",
    "PROFILE_SHARE",
    "CV_IMPORT",
    "MANUAL",
    "REFERRAL",
    "DECLARED_EXTERNAL",
    "UNKNOWN"
  );

  public static String text(Map<String, ?> b, String key) {
    Object v = b.get(key);
    if (v == null) return null;
    if (!(v instanceof String)) throw Access.error(
      400,
      "Champ texte attendu : " + key
    );
    String s = v.toString().trim();
    if (s.length() > 30000) throw Access.error(400, "Champ trop long : " + key);
    return s;
  }

  public static Long id(Map<String, ?> b, String key) {
    Object v = b.get(key);
    if (
      !(v instanceof Number n) ||
      n.longValue() < 1 ||
      n.doubleValue() != n.longValue()
    ) throw Access.error(400, "Identifiant invalide : " + key);
    return n.longValue();
  }

  public static void required(String s, String label) {
    if (s == null || s.isBlank()) throw Access.error(
      400,
      label + " est obligatoire."
    );
  }

  public static String allowed(String s, List<String> values) {
    if (s == null || !values.contains(s)) throw Access.error(
      400,
      "Valeur invalide : " + s
    );
    return s;
  }

  private Fields() {}
}
