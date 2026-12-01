# THE BLOOM HAVEN — Terrarium Manager 2.0

A modular React + TypeScript + Vite foundation for botanical inventory, production, POS and business management.

## Run locally
```bash
npm install
npm run dev
```
Build check:
```bash
npm run build
```

## Included in this phase
- Botanical responsive dashboard and navigation
- Inventory register with stock adjustments and low-stock status
- Multi-item sales cart, discounts, payment method and customer details
- Production recipes with material consumption and batch history
- Customer records and expense register
- Revenue / cost overview and simple performance chart
- Portuguese / English interface
- Local browser persistence and JSON backup export/import
- Legacy localStorage migration from `terrarium_db` (best-effort, retains original key)

## Important
This phase remains local-first. It does NOT include Supabase, authentication, cross-device synchronization, barcode scanning, PDF generation, email delivery or PWA installation yet. Those will be added after this front-end foundation is reviewed and tested.

## Data
The new app uses `tbh_manager_v2`. It offers JSON export/import in Settings. Existing `terrarium_db` data is read during first launch when the new key is empty. Keep a separate backup before migrating.
