package com.smartrecruit;

import com.smartrecruit.service.CvProfile;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CvProfileTest {
  @Test void extractsLiteralFieldsAndSections() {
    var fields = CvProfile.suggest("""
      Lina TEST
      Développeuse Java
      lina@example.test | 06 00 00 00 00 | Rabat, Maroc
      Entreprise : Laboratoire de test
      Profil
      Préparation de projets.
      Compétences techniques
      Java
      SQL
      Formation : École
      Expériences professionnelles
      Stage
      Langues
      Français
      """, "lina@example.test", "Lina Test");
    assertEquals("Lina",fields.get("firstName"));
    assertEquals("TEST",fields.get("lastName"));
    assertEquals("Développeuse Java",fields.get("jobTitle"));
    assertEquals("06 00 00 00 00",fields.get("phone"));
    assertEquals("Rabat, Maroc",fields.get("location"));
    assertEquals("Laboratoire de test",fields.get("company"));
    assertEquals("Java, SQL",fields.get("skills"));
    assertEquals("École",fields.get("education"));
    assertEquals("Stage",fields.get("experience"));
    assertEquals("Préparation de projets.",fields.get("bio"));
  }
  @Test void avoidsUnknownFieldsAndConflictingIdentity() {
    assertTrue(CvProfile.suggest("x@example.test\nVille : Rabat","y@example.test","Test").isEmpty());
    assertTrue(CvProfile.suggest("","test","Test").isEmpty());
    var fields = CvProfile.suggest("Skills: Java\nEducation: College\nPhone: ???","test","Test");
    assertEquals(2,fields.size());
    assertEquals("College",fields.get("education"));
  }
}
