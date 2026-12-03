// GÉNÉRÉ par `make catalog` depuis infra/actions/catalog.yaml — NE PAS ÉDITER (ADR 0013).
export const catalog = [
  {
    "id": "crm_get_customer",
    "kind": "read",
    "server": "crm",
    "roles": [],
    "confirmation": "none",
    "flag": "agent.tool.crm_get_customer",
    "pii": true,
    "owner": "poc-team",
    "status": "active"
  },
  {
    "id": "crm_update_email",
    "kind": "write",
    "server": "crm",
    "roles": [
      "crm-writer"
    ],
    "confirmation": "required",
    "flag": "agent.tool.crm_update_email",
    "pii": true,
    "owner": "poc-team",
    "status": "active"
  },
  {
    "id": "show_customer_card",
    "kind": "ui",
    "server": "agent",
    "roles": [],
    "confirmation": "none",
    "flag": null,
    "pii": true,
    "owner": "poc-team",
    "status": "active"
  },
  {
    "id": "show_confirm_action",
    "kind": "ui",
    "server": "agent",
    "roles": [],
    "confirmation": "none",
    "flag": null,
    "pii": false,
    "owner": "poc-team",
    "status": "active"
  }
] as const;
