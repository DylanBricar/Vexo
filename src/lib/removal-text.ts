type RemovalText = { title: string; effect: string; action: string };

/**
 * The first participant deletes for both people; the second only hides messages
 * for themselves. The wording must always match that server behavior.
 */
export function describeRemoval(
  kind: "message" | "clear" | "wipe",
  deletesForBoth: boolean,
): RemovalText {
  if (kind === "wipe")
    return {
      title: "Nettoyer la base de données ?",
      effect:
        "Tous les messages et médias seront supprimés définitivement pour vous deux, et les statuts de présence remis à zéro.",
      action: "Tout nettoyer",
    };
  if (kind === "clear")
    return deletesForBoth
      ? {
          title: "Supprimer toute la conversation ?",
          effect:
            "Tous les messages et médias seront supprimés définitivement pour vous deux.",
          action: "Tout supprimer",
        }
      : {
          title: "Masquer toute la conversation ?",
          effect:
            "Les messages actuels disparaîtront définitivement de ton écran. L'autre personne les verra toujours.",
          action: "Tout masquer",
        };
  return deletesForBoth
    ? {
        title: "Supprimer ce message ?",
        effect: "Il sera supprimé définitivement pour vous deux.",
        action: "Supprimer",
      }
    : {
        title: "Masquer ce message ?",
        effect:
          "Il disparaîtra définitivement de ton écran. L'autre personne le verra toujours.",
        action: "Masquer",
      };
}
