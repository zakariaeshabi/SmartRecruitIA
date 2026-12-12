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

  @ExceptionHandler({
    org.springframework.web.servlet.resource.NoResourceFoundException.class,
    org.springframework.web.servlet.NoHandlerFoundException.class,
  })
  ResponseEntity<?> notFound(Exception e) {
    return ResponseEntity.status(404).body(Map.of("error", "Ressource introuvable."));
  }

  @ExceptionHandler(org.springframework.web.HttpRequestMethodNotSupportedException.class)
  ResponseEntity<?> method(org.springframework.web.HttpRequestMethodNotSupportedException e) {
    HttpHeaders headers = new HttpHeaders();
    if (e.getSupportedHttpMethods() != null) headers.setAllow(e.getSupportedHttpMethods());
    return new ResponseEntity<>(Map.of("error", "Méthode HTTP non autorisée."), headers, HttpStatus.METHOD_NOT_ALLOWED);
  }

  @ExceptionHandler(org.springframework.web.HttpMediaTypeNotSupportedException.class)
  ResponseEntity<?> media(Exception e) {
    return ResponseEntity.status(415).body(Map.of("error", "Type de contenu non pris en charge."));
  }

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
    org.springframework.web.bind.MissingServletRequestParameterException.class,
    org.springframework.web.multipart.support.MissingServletRequestPartException.class,
    org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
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
