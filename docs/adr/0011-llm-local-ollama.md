# ADR 0011 — LLM local via Ollama

**Statut :** Acceptée (lecture vérifiée avec un vrai modèle ; écriture : garde-fou vérifié, enchaînement du modèle à fiabiliser)

## Contexte
Il faut pouvoir exécuter l'agent avec un vrai LLM sans clé `ANTHROPIC_API_KEY`. Une souscription Claude personnelle n'est pas un substitut (jetons liés à Claude Code/claude.ai, hors du conteneur, usage mono-utilisateur) ; sa conformité relève de Legal/Compliance. La machine de dev a 16 Go de RAM.

## Décision
- `AGENT_MODEL=ollama/<modèle>` → `resolveModel()` (`services/agent/src/config.ts`) renvoie `{ id, url: OLLAMA_BASE_URL, apiKey }` : endpoint local compatible OpenAI. Le registre Mastra (`@mastra/core` 1.85.0) ne connaît qu'Ollama Cloud, d'où le `url` explicite.
- Modèle retenu : **`qwen3.5:4b`** (≈4 Go, expose les `tools`, rapide). Secours : `qwen3:8b` (≈5 Go) si le tool calling s'avère trop approximatif. Critère : fiabilité du tool calling (`crm_get_customer` → `show_customer_card`, arguments JSON stricts).
- Ollama tourne **sur l'hôte** (Metal), pas dans la VM Podman (3,7 Go, sans GPU). Le conteneur `agent` l'appelle via `host.containers.internal` (vérifié : joignable alors qu'Ollama écoute sur 127.0.0.1).
- Réglages côté Ollama : `OLLAMA_CONTEXT_LENGTH=8192` (4096 par défaut, trop court avec prompt + schémas d'outils), `OLLAMA_KEEP_ALIVE=2m`. Version testée : Ollama 0.40.19.

## Constats (2026-12-02, `qwen3.5:4b`)
- Lecture : `crm_get_customer` puis `CustomerCard`, OK.
- Écriture : avec la nouvelle valeur dans la demande, le modèle appelle `show_confirm_action` mais enchaîne `crm_update_email` dans le même tour ; le garde-fou serveur (ADR 0006) refuse, l'email reste inchangé. Sans la valeur, il la demande (pas de surface).
- Latence ≈ 50 s pour 4 appels d'outils : acceptable hors temps réel.

## Conséquences
- Aucune clé, aucun coût ; qualité de tool calling inférieure à un modèle hébergé.
- Le garde-fou d'écriture reste côté serveur (ADR 0006) : un petit modèle qui se trompe ne peut pas écrire sans confirmation.
- `AGENT_MODEL=mock` reste le mode des tests et de la CI (ADR 0009) ; `scripts/e2e_agent.py` est écrit pour le mock, pas pour un vrai modèle non déterministe.
