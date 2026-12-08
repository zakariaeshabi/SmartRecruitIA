package com.smartrecruit.service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Component;

@Component
public class TextExtractor {

  public String extract(String filename, byte[] data) throws IOException {
    String n = filename.toLowerCase();
    if (n.endsWith(".pdf")) {
      try (PDDocument doc = Loader.loadPDF(data)) {
        return clean(new PDFTextStripper().getText(doc));
      }
    }
    if (n.endsWith(".docx")) {
      try (
        XWPFDocument d = new XWPFDocument(new ByteArrayInputStream(data));
        XWPFWordExtractor ex = new XWPFWordExtractor(d)
      ) {
        return clean(ex.getText());
      }
    }
    throw new IllegalArgumentException(
      "Format non supporte : PDF ou DOCX uniquement"
    );
  }

  private String clean(String s) {
    return s == null ? "" : s.replace("\0", "").trim();
  }
}
