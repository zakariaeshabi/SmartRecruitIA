package com.smartrecruit.controller;

import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<?> status(ResponseStatusException e) {
    return ResponseEntity.status(e.getStatusCode()).body(
      Map.of(
        "error",
        e.getReason() == null ? "Opération impossible" : e.getReason()
      )
    );
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ResponseEntity<?> validation(MethodArgumentNotValidException e) {
    return ResponseEntity.badRequest().body(
      Map.of(
        "error",
        e
          .getBindingResult()
          .getFieldErrors()
          .stream()
          .map(f -> f.getField() + " : " + f.getDefaultMessage())
          .toList()
      )
    );
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<?> duplicate(DataIntegrityViolationException e) {
    return ResponseEntity.status(409).body(
      Map.of(
        "error",
        "Ces données existent déjà ou sont liées à un autre enregistrement."
      )
    );
  }

  @ExceptionHandler({
    IllegalArgumentException.class,
    org.springframework.http.converter.HttpMessageNotReadableException.class,
  })
  ResponseEntity<?> invalid(Exception e) {
    return ResponseEntity.badRequest().body(
      Map.of("error", "Requête invalide. Vérifiez les champs et les dates.")
    );
  }

  @ExceptionHandler(MaxUploadSizeExceededException.class)
  ResponseEntity<?> size(Exception e) {
    return ResponseEntity.status(413).body(
      Map.of("error", "Le fichier dépasse la taille autorisée (10 Mo).")
    );
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<?> unexpected(Exception e) {
    org.slf4j.LoggerFactory.getLogger(ApiErrors.class).error(
      "Erreur serveur de type {}",
      e.getClass().getSimpleName()
    );
    return ResponseEntity.internalServerError().body(
      Map.of("error", "Erreur interne. Aucune réussite ne peut être confirmée.")
    );
  }
}
