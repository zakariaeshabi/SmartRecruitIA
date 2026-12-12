package com.smartrecruit;

import static org.junit.jupiter.api.Assertions.*;
import com.smartrecruit.service.TextExtractor;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.Test;

class ResumeFormatTests {
  final TextExtractor extractor = new TextExtractor();

  @Test void realPdfTextIsExtracted() throws Exception {
    try (var doc = new PDDocument(); var out = new ByteArrayOutputStream()) {
      var page = new PDPage();
      doc.addPage(page);
      try (var content = new PDPageContentStream(doc, page)) {
        content.beginText();
        content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
        content.newLineAtOffset(50, 700);
        content.showText("CV fictif - Java PostgreSQL");
        content.endText();
      }
      doc.save(out);
      assertTrue(extractor.extract("CV.PDF", out.toByteArray()).contains("Java PostgreSQL"));
    }
  }

  @Test void realDocxPreservesFrenchText() throws Exception {
    try (var doc = new XWPFDocument(); var out = new ByteArrayOutputStream()) {
      doc.createParagraph().createRun().setText("Étudiante en ingénierie : Java et PostgreSQL.");
      doc.write(out);
      assertEquals("Étudiante en ingénierie : Java et PostgreSQL.", extractor.extract("CV.DOCX", out.toByteArray()));
    }
  }

  @Test void corruptPdfIsNotAcceptedAsText() {
    assertThrows(IOException.class, () -> extractor.extract("fake.pdf", "Not a PDF".getBytes(StandardCharsets.UTF_8)));
  }

  @Test void unsupportedFileIsRejected() {
    assertThrows(IllegalArgumentException.class, () -> extractor.extract("cv.html", "<script>bad()</script>".getBytes(StandardCharsets.UTF_8)));
  }

  @Test void blankPdfHasNoInventedText() throws Exception {
    try (var doc = new PDDocument(); var out = new ByteArrayOutputStream()) {
      doc.addPage(new PDPage());
      doc.save(out);
      assertTrue(extractor.extract("blank.pdf", out.toByteArray()).isBlank());
    }
  }
}
