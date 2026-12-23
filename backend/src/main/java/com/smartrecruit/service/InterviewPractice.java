package com.smartrecruit.service;

import com.smartrecruit.model.JobOffer;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class InterviewPractice {
  private final AiService ai;

  public record Session(List<String> questions, boolean generated) {}
  public record Review(String feedback, boolean generated) {}

  public Session start(JobOffer offer, boolean useAi) {
    if (useAi) {
      try {
        List<String> questions = ai.coach(
          "Propose exactement cinq questions courtes pour simuler un entretien sur cette offre. "
          + "Une par ligne, sans numéro ni introduction, terminée par un point d’interrogation. "
          + "Couvre motivation, compétence technique, mise en situation, collaboration et prise de poste.",
          context(offer)
        ).lines().map(s -> s.replaceFirst("^\\s*(?:[-*•]|\\d+[.)])?\\s*", "").strip())
          .filter(s -> !s.isEmpty()).distinct().toList();
        if (questions.size() == 5 && questions.stream().allMatch(q ->
          q.endsWith("?") && q.length() <= 500)) return new Session(questions, true);
      } catch (ResponseStatusException e) {
        checkProviderFailure(e);
      }
    }
    List<String> skills = skills(offer);
    String skill = skills.isEmpty() ? "la compétence centrale de ce poste" : skills.get(0);
    String task = skills.size() > 1 ? "une tâche qui mobilise " + skills.get(1) : "une mission prioritaire";
    return new Session(List.of(
      "Qu’est-ce qui vous attire dans le poste « " + clip(offer.getTitle(), 180)
        + " » et quelle expérience vous y prépare ?",
      "Sur quel projet avez-vous mis en pratique " + skill + " et avec quel résultat ?",
      "Un obstacle retarde " + task + ". Comment identifiez-vous la cause et adaptez-vous votre plan ?",
      "Pouvez-vous raconter un désaccord au sein d’une équipe et expliquer comment vous l’avez résolu ?",
      "Quelles seraient vos deux priorités le premier mois à ce poste et comment mesureriez-vous vos progrès ?"
    ), false);
  }

  public Review review(JobOffer offer, int step, String question, String answer, boolean useAi) {
    if (useAi) {
      try {
        String feedback = ai.coach(
          "Commente uniquement la réponse à la question d’entretien. En trois phrases courtes au maximum, "
          + "relève un élément précis de la réponse, indique un point à approfondir et propose une piste "
          + "concrète liée au poste. Si la réponse est hors sujet, aide à la recentrer.",
          context(offer) + "\nQuestion : " + question + "\nRéponse : " + answer
        ).strip();
        if (!feedback.isEmpty() && feedback.length() <= 1400) return new Review(feedback, true);
      } catch (ResponseStatusException e) {
        checkProviderFailure(e);
      }
    }
    String suggestion = switch (step) {
      case 1 -> "Reliez une mission de l’offre à une réalisation dont vous êtes responsable.";
      case 2 -> "Décrivez le problème, votre choix technique et un résultat vérifiable.";
      case 3 -> "Précisez quel premier test vous feriez et à quel moment vous préviendriez votre équipe.";
      case 4 -> "Expliquez le point de vue de l’autre personne et ce qui a permis d’aboutir à un accord.";
      default -> "Associez à chaque priorité une échéance et un critère de réussite observable.";
    };
    String response = answer.strip().toLowerCase(Locale.ROOT);
    String lead;
    if (response.split("\\s+").length < 12) {
      lead = "Votre réponse est courte. Développez-la avec un exemple précis.";
    } else {
      Optional<String> mentioned = skills(offer).stream()
        .filter(s -> response.contains(s.toLowerCase(Locale.ROOT))).findFirst();
      lead = mentioned.map(s -> "Vous évoquez « " + s + " ». Précisez votre contribution personnelle.")
        .orElseGet(() -> response.matches("(?s).*\\d.*")
          ? "Vous citez un chiffre. Expliquez ce qu’il mesure et comment vous l’avez obtenu."
          : "Pour rendre votre exemple plus parlant, donnez un résultat concret, même qualitatif.");
    }
    return new Review(lead + " " + suggestion, false);
  }

  private static void checkProviderFailure(ResponseStatusException e) {
    if (e.getStatusCode().value() != 429 && !e.getStatusCode().is5xxServerError()) throw e;
  }

  private static String context(JobOffer o) {
    return "Poste : " + clip(o.getTitle(), 180) + "\nCompétences : " + clip(o.getRequiredSkills(), 400)
      + "\nMissions : " + clip(o.getDescription(), 650);
  }

  private static String clip(String value, int max) {
    return value == null ? "" : value.substring(0, Math.min(value.length(), max));
  }

  private static List<String> skills(JobOffer offer) {
    return Arrays.stream(Objects.toString(offer.getRequiredSkills(), "").split("[,;\\n|]"))
      .map(String::strip).filter(s -> !s.isEmpty() && s.length() <= 80).distinct().toList();
  }
}
