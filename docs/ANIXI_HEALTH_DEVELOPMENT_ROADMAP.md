# Anixi Health Development Roadmap

## Purpose

This roadmap converts the Doctor Feedback Report and the current Doctor Portal code review into an implementation plan. It covers the Doctor Portal frontend and the Django backend work required to deliver complete product capabilities.

## Status definitions

| Status | Meaning |
| --- | --- |
| Implemented | The capability is present and usable in the current Doctor Portal. |
| Partial | Part of the workflow exists, but important functionality, integration, or validation is missing. |
| Not implemented | No complete product capability was identified in the current frontend. |
| Backend verification required | The frontend alone cannot prove the required infrastructure or server-side capability. |

## Planning assumptions

- Estimates use person-days for engineering effort and include development and focused automated tests, but exclude user acceptance testing, product/legal review, procurement, and third-party onboarding lead time.
- Small = 1-3 days, Medium = 4-10 days, Large = 11-25 days, Extra large = 26+ days.
- Backend tasks require coordination with the Anixi Django API repository.
- Clinical write operations must be authorized and audited on the server. Frontend access checks alone are not sufficient.
- No patient information may be included in analytics, logs, backups, or crash reports without a documented legal and security basis.
- This roadmap covers features requested in the Doctor Feedback Report and selected release-readiness work required to implement them safely.

## Phase 0: Foundations and release readiness

**Goal:** establish the security, data-contract, and delivery foundations required by subsequent features.

### FR-01: API versioning and capability contract

**Priority:** P0  
**Status:** Partial  
**Estimate:** 8-12 person-days across repositories

**Frontend tasks**

- Add typed API capability/version discovery.
- Disable features cleanly when the API does not support them.
- Surface actionable version or endpoint mismatch errors.
- Add integration-contract tests for required envelopes and error responses.

**Backend tasks**

- Publish `/api/v1/capabilities/` with feature versions and requirements.
- Standardize success, validation, permission, conflict, and retryable error responses.
- Define idempotency and version-precondition headers for clinical mutations.

**Acceptance criteria**

- Unsupported backend capabilities never appear as successful operations.
- Every mutating workflow has a defined validation and conflict response.
- Frontend and backend contract tests execute in CI.
- Capability discovery is cached and refreshed after authentication.

### FR-02: CI and production-build health

**Priority:** P0  
**Status:** Partial  
**Estimate:** 2-4 person-days

**Current evidence**

- All 126 current Jest tests pass.
- The production `CI=true` build currently fails on unused imports in the post-consult page.

**Tasks**

- Resolve current lint/build failures.
- Add `npm run typecheck`, `npm run lint`, and focused production-build checks.
- Add required pull-request checks for tests, lint, type checking, and build.
- Add dependency and secret scanning.

**Acceptance criteria**

- A clean checkout passes lint, type checking, tests, and production build.
- Production builds run with warnings treated as errors.
- CI prevents merges when any required check fails.

### FR-03: Security and privacy baseline

**Priority:** P0  
**Status:** Partial  
**Estimate:** 12-20 person-days

**Tasks**

- Define clinical-data classification and retention policy.
- Move long-lived tokens away from JavaScript-accessible storage where technically feasible, using secure HTTP-only cookies and CSRF protection.
- Add Content Security Policy, clickjacking, referrer, and permissions policies.
- Establish safe audit-log, telemetry, and error-reporting rules.
- Add object/action authorization tests for doctor, caregiver, clinic staff, partner, and employer roles.
- Define patient identity/biometric consent and deletion controls before implementing facial recognition.

**Acceptance criteria**

- Security tests demonstrate that one user cannot access another practice or patient's records by changing identifiers.
- Sensitive tokens and patient information do not appear in client logs or analytics.
- Security headers are deployed and verified.
- Biometric data is blocked until its lawful basis, consent, storage, retention, and deletion requirements are approved.

---

## Phase 1: Correct data identification and discoverability

### F-01: Patient identifiers and file number display

**Priority:** P0  
**Status:** Partial  
**Estimate:** 6-10 person-days

**Feature specification**

The portal must display a patient's file number and a masked national ID/passport number consistently in patient lists, profiles, clinical records, search results, appointment contexts, and printed documents where authorized.

**Frontend tasks**

- Extend the patient type and API mappers with:
  - `fileNumber`
  - `idNumber` or `identificationNumber`
  - `identificationType`
  - masked display value
- Display file number in the patient identity card and full-details view.
- Mask identification numbers by default and require explicit permission/reveal interaction.
- Show identifiers in appointment and medical-record context.
- Add validation to create/edit patient workflows.

**Backend tasks**

- Ensure patient identifiers are part of roster and patient APIs.
- Enforce uniqueness and normalization rules per practice.
- Support ID, passport, and practice-generated file numbers.
- Provide masked and authorized unmasked representations.
- Audit identifier reveals and changes.

**Acceptance criteria**

- Authorized users can identify the same patient consistently across all clinical surfaces.
- Two patients in one practice cannot receive duplicate active file numbers.
- ID/passport values are masked unless the user has the relevant permission.
- Exports and audit logs obey the same masking and authorization rules.

### F-02: Global search by file number, ID, or passport

**Priority:** P0  
**Status:** Not implemented  
**Estimate:** 5-9 person-days

**Dependencies:** F-01, server authorization/indexing

**Frontend tasks**

- Expand global search matching and result metadata.
- Add debounced server-side search.
- Show which field matched without exposing the full identifier.
- Add keyboard navigation and no-result/error states.
- Add pagination or limited result counts for large rosters.

**Backend tasks**

- Add indexed search fields for file number and normalized ID/passport.
- Apply doctor/practice scope before returning results.
- Log searches or suspicious repeated identifier lookups according to policy.
- Provide deterministic relevance ordering and pagination.

**Acceptance criteria**

- Partial and exact searches work for name, email, file number, ID, and passport.
- Unauthorized patients are never returned.
- Search responds within the agreed performance budget for the target roster size.
- Masked identifiers remain masked in results.

---

## Phase 2: Practice and clinical workflow completion

### F-03: Digital clinical forms and template builder

**Priority:** P1  
**Status:** Partial  
**Estimate:** 20-35 person-days

**Feature specification**

Practices need reusable digital clinical forms that can be attached to appointments, completed during consultation, versioned, printed, and retained in the patient record.

**Frontend tasks**

- Build a form-template library and editor.
- Support text, number, date, select, checkbox, signature, body-map/image attachment, and calculated fields.
- Add required-field validation and conditional sections.
- Allow a form instance to be started, saved as draft, completed, signed, and finalized.
- Display versioned forms in medical records and PDFs.
- Add permissions for creating templates versus completing forms.

**Backend tasks**

- Store immutable template versions and patient form instances.
- Support draft/finalized states, signatures, timestamps, and authorship.
- Enforce patient/practice access and prevent silent alteration after finalization.
- Provide PDF generation and audit history.

**Acceptance criteria**

- A practice can create and reuse a form template.
- A clinician can complete and resume a form for one appointment.
- Finalized forms are immutable and attributable.
- Completed forms appear in the clinical record and print/PDF output.
- Existing template edits do not alter previously completed forms.

### F-04: Nursing agency management

**Priority:** P1  
**Status:** Not implemented  
**Estimate:** 20-35 person-days

**Feature specification**

Clinic teams must manage approved nursing agencies, agency staff, service requests, patient assignments, visit schedules, and completion notes.

**Frontend tasks**

- Add agency directory and onboarding.
- Add nurse/staff roster with credentials and availability.
- Add service-request creation, assignment, scheduling, and cancellation.
- Add mobile-friendly visit completion and clinical handover views.
- Add agency performance, status, and outstanding-work dashboards.

**Backend tasks**

- Define agency, staff, service, assignment, credential, and visit entities.
- Enforce practice, patient, and agency authorization boundaries.
- Add assignment rules, status transitions, notifications, and audit events.
- Support contractual, billing, and consent metadata.

**Acceptance criteria**

- A clinic can onboard an agency and authorized agency staff.
- Agency staff only see assigned patients and tasks.
- A service request progresses through defined statuses.
- Completion notes appear in the authorized patient record.
- Every assignment and access event is auditable.

### F-05: Automatic appointment categorization

**Priority:** P1  
**Status:** Partial  
**Estimate:** 8-15 person-days

**Frontend tasks**

- Provide visible category assignment and explanation.
- Allow authorized manual override with a required reason.
- Display confidence and routing source where applicable.
- Add category filters to schedule, queue, reports, and notifications.

**Backend tasks**

- Define deterministic category rules.
- Assign category during booking/import/update.
- Preserve manual overrides and rule version.
- Reprocess records safely when rules change.
- Add tests for edge cases and conflicting rules.

**Acceptance criteria**

- New appointments are assigned before appearing in operational queues.
- Rules are reproducible and versioned.
- An override requires permission and records the reason.
- Existing appointments are not silently recategorized.

### F-06: Dedicated prescription dictation

**Priority:** P2  
**Status:** Partial  
**Estimate:** 6-10 person-days

**Dependencies:** existing Ayah voice and prescription workflows

**Frontend tasks**

- Add voice dictation directly inside the prescription editor.
- Show live or streamed transcription clearly.
- Separate dictation from final prescription content.
- Require clinician review, edit, and explicit save/sign.
- Support medication-field extraction as a suggestion, not an automatic prescription.

**Backend tasks**

- Add prescription-specific transcription context.
- Return structured medication suggestions with confidence and warnings.
- Record model/version and review actions.

**Acceptance criteria**

- Dictation never automatically finalizes or sends a prescription.
- The clinician can replay/edit the transcript and resulting draft.
- Drug, dose, route, frequency, and duration remain reviewable fields.
- All generated content is attributable and auditable.

---

## Phase 3: Offline mode, synchronization, backup, and restore

### F-07: PWA application shell

**Priority:** P0  
**Status:** Not implemented  
**Estimate:** 4-8 person-days

**Frontend tasks**

- Register a production-only service worker.
- Cache versioned static assets and a safe application shell.
- Add offline fallback and update activation behavior.
- Update the web app manifest and install metadata.
- Test cache cleanup and release upgrades.

**Backend tasks**

- None required beyond correct cache headers and API CORS policy.

**Acceptance criteria**

- An already-loaded portal can reload while offline.
- Stale JavaScript bundles cannot mix with newer application data.
- Service-worker activation does not break authenticated navigation.
- The user can receive a controlled application update.

### F-08: Offline read cache

**Priority:** P1  
**Status:** Not implemented  
**Estimate:** 15-25 person-days

**Frontend tasks**

- Use IndexedDB for explicitly allowed, encrypted-sensitive read models.
- Define per-resource freshness and retention.
- Provide cached-data timestamps and stale indicators.
- Cache selected recent patients, appointments, and reference data only.
- Implement secure cache purge on logout, account switch, and remote revocation.

**Backend tasks**

- Expose resource version, last-modified, and authorization metadata.
- Support conditional requests and incremental synchronization.
- Provide invalidation or revision events for modified clinical records.

**Acceptance criteria**

- The user knows when information is stale or cached.
- Cached records disappear when access is revoked or the user logs out.
- No data from a previous practice/user appears after account switching.
- The cache contains only explicitly approved data classes.

### F-09: Offline write queue and conflict-aware synchronization

**Priority:** P0  
**Status:** Not implemented  
**Estimate:** 20-35 person-days

**Feature specification**

Supported JSON-based mutations may be saved while offline and replayed after connectivity returns. Binary uploads, authentication, voice streaming, and non-idempotent external actions remain online-only.

**Frontend tasks**

- Store queued mutations in IndexedDB.
- Display queue count, operation age, failures, and status.
- Replay in dependency order when online.
- Stop on unresolved authorization or data conflicts.
- Add retry, discard, and review controls.
- Do not queue destructive or externally irreversible actions unless explicitly approved.
- Never queue secrets or bearer tokens as part of operation payloads.

**Backend tasks**

- Support `Idempotency-Key`.
- Detect and reject conflicts using entity revisions or ETags.
- Return stable conflict details and current server versions.
- Add replay-safe behavior to supported endpoints.
- Define operation-specific retry policies.
- Audit offline-created and replayed operations.

**Acceptance criteria**

- Repeated replay of the same operation produces at most one server mutation.
- Version conflicts never overwrite newer server data silently.
- A 401/403 or expired refresh token stops synchronization without discarding the queue.
- The user can resolve or discard a failed operation.
- Binary uploads and voice/auth operations are rejected as non-queueable.

### F-10: Encrypted local backup and restore

**Priority:** P1  
**Status:** Not implemented  
**Estimate:** 10-18 person-days

**Frontend tasks**

- Export approved local-only settings, drafts, and offline queue to an encrypted file.
- Use an established authenticated encryption scheme and password-based key derivation.
- Require a strong passphrase and confirmation.
- Validate format/version/integrity before restoring.
- Exclude server-held clinical records and access/refresh tokens.
- Preview backup date and contents before restore.

**Backend tasks**

- If server backup is required, provide practice-level backup policies and export APIs.
- Define restore permissions and audit events.
- Clarify whether local restore is configuration-only or can recreate server mutations.

**Acceptance criteria**

- A backup cannot be read with an incorrect password.
- Restoring a damaged or unsupported file leaves existing data unchanged.
- Restoring does not import bearer tokens or silently modify server clinical data.
- The user is warned that a backup password cannot be recovered by Anixi.
- Backup generation and restore are audited where required.

---

## Phase 4: Financial and integration capabilities

### F-11: Apple Pay, Samsung Pay, and Google Pay

**Priority:** P1  
**Status:** Not implemented  
**Estimate:** 25-45 person-days plus provider lead time

**Feature specification**

Provide secure payment links or hosted checkouts accessible from invoices. The browser portal should not collect raw card details unless Anixi intentionally enters the required payment-compliance scope.

**Frontend tasks**

- Add invoice payment state, payment-link expiry, and retry UI.
- Integrate provider-hosted checkout or wallet buttons.
- Handle success, cancellation, pending, and failure redirects.
- Add receipt and payment-history views.
- Support refunds/charge reversals only through authorized workflows.

**Backend tasks**

- Select a South African/global payment provider supporting the required wallets.
- Create payment intents and hosted checkout sessions.
- Verify signed webhooks idempotently.
- Record payment, settlement, refund, and reconciliation states.
- Add amount/currency tamper protection and duplicate-payment prevention.

**External dependencies**

- Payment-provider merchant account.
- Domain and webhook verification.
- Wallet and compliance onboarding.
- Legal/commercial approval of fees, refunds, and retention terms.

**Acceptance criteria**

- Only provider-hosted or tokenized payment interfaces collect payment credentials.
- Paid status is changed only by a verified backend webhook/event.
- Duplicate webhook delivery does not duplicate payment records.
- Invoice amount and currency cannot be altered through a client request.
- Payment history is reconciled and auditable.

### F-12: Private cloud storage per practice

**Priority:** P0  
**Status:** Backend verification required  
**Estimate:** 20-40 person-days after infrastructure design

**Feature specification**

Each practice must have enforceable storage isolation, encryption, retention, access audit, and recovery controls. Implementation may use tenant-specific prefixes, buckets, encryption keys, or a hybrid model, subject to the threat model and provider capability.

**Backend/infrastructure tasks**

- Document the current storage architecture and tenant-isolation boundary.
- Select isolated tenant key/prefix strategy.
- Add signed upload/download URLs with short expiry.
- Enforce object ownership and practice/patient authorization.
- Configure encryption at rest, key rotation, malware scanning, lifecycle/retention, and backup.
- Add storage audit and deletion workflows.
- Define disaster recovery RPO/RTO and test restoration.

**Frontend tasks**

- Continue using authorized API-issued upload/download URLs.
- Present storage quota, upload failures, retention, and deletion states.
- Do not expose provider credentials or reusable unsigned object URLs.

**Acceptance criteria**

- One practice cannot access another practice's object by changing a path or identifier.
- Encryption and access logging are enabled and monitored.
- Deletion/retention rules are verified.
- Restore drills meet the agreed RPO/RTO.
- Tenant isolation is tested automatically.

---

## Phase 5: Facial recognition and identity assurance

### F-13: Consent-based patient identity verification

**Priority:** P2  
**Status:** Not implemented  
**Estimate:** 30-60 person-days plus legal/vendor review

**Feature specification**

Facial verification must be optional, consent-based, privacy-reviewed, and used as an identity signal rather than sole clinical authorization. It must not be implemented before lawful processing, retention, accuracy, and accessibility requirements are approved.

**Frontend tasks**

- Add purpose, consent, withdrawal, and retention disclosures.
- Implement an accessible camera/capture workflow.
- Add liveness and retry guidance without medical or demographic claims.
- Provide a non-biometric alternative.
- Show verification state without storing biometric images locally.

**Backend tasks**

- Perform privacy, POPIA, security, and threat-model review.
- Select and assess a biometric provider or define internal architecture.
- Minimize storage; prefer provider reference/template storage where lawful.
- Define retention, deletion, correction, appeal, and manual-review workflows.
- Test accuracy and bias across approved target populations.
- Add strict authorization and audit records.

**Acceptance criteria**

- No enrollment or comparison occurs before informed consent.
- A patient can use an accessible non-biometric alternative.
- Biometric templates and source images are encrypted, access-controlled, and retention-limited.
- The user can withdraw consent and request deletion.
- The feature cannot grant record access by itself.
- A human/manual process handles uncertain matches and disputes.

---

## Phase 6: Quotes, crop reliability, and enhancements

### F-14: Quote workflow

**Priority:** P2  
**Status:** Not implemented  
**Estimate:** 10-18 person-days

**Frontend tasks**

- Add quote creation from services, appointments, or patient records.
- Support validity dates, line items, taxes, notes, currency, approval, and revisions.
- Send/share quotes and provide quote-to-invoice conversion.
- Add expired, accepted, declined, and superseded states.

**Backend tasks**

- Add quote entities, numbering, versioning, PDF generation, and status rules.
- Enforce currency, pricing, expiration, and conversion rules.
- Audit quote revisions and approvals.

**Acceptance criteria**

- A quote can be revised without altering an already accepted version.
- Accepted quotes convert into one invoice without duplicate conversion.
- Expired quotes cannot be accepted.
- All monetary values are calculated server-side.

### F-15: Image crop reliability

**Priority:** P1  
**Status:** Implemented, hardening recommended  
**Estimate:** 3-5 person-days

**Tasks**

- Add automated browser tests for desktop and mobile crop flows.
- Validate large/rotated images and browser-specific canvas behavior.
- Preserve aspect ratio and prevent low-resolution uploads.
- Add clear failures for unsupported formats and memory constraints.
- Verify cropped and original-image workflows across profile photo and logo surfaces.

**Acceptance criteria**

- A supported image produces the same crop preview and uploaded result.
- “Use original image” is deterministic and size-limited.
- The crop modal is keyboard accessible.
- No object URLs, temporary canvases, or memory-heavy state leak after closing.

---

## Delivery sequence

### Release 1: Safety and correctness

1. FR-02 CI/build health.
2. FR-03 security/privacy baseline.
3. F-01 patient identifiers.
4. F-02 global identifier search.
5. FR-01 API capability and contract standardization.

**Expected result:** accurate patient identification, reliable search, and a production pipeline that enforces quality.

### Release 2: Offline resilience

1. F-07 PWA shell.
2. F-09 offline write queue with idempotent backend support.
3. F-10 encrypted backup and restore.
4. F-08 selected offline read cache.

**Expected result:** offline reload, transparent queued changes, safe conflict handling, and recoverable local state.

### Release 3: Clinical workflow expansion

1. F-03 digital clinical forms.
2. F-05 automatic appointment categorization.
3. F-06 prescription dictation.
4. F-04 nursing agency management.

**Expected result:** lower administrative effort and complete clinical workflow support.

### Release 4: Revenue and infrastructure

1. F-12 private cloud storage isolation.
2. F-11 wallet payments.
3. F-14 quote workflow.

**Expected result:** secure storage isolation and a complete quote-to-payment workflow.

### Release 5: Regulated identity enhancement

1. F-13 facial verification after legal/privacy approval.

**Expected result:** optional identity assurance with a non-biometric fallback and auditable consent.

---

## Recommended initial sprint backlog

### Sprint 1: 10 working days

- Fix the CI production build.
- Define and test API error contracts.
- Extend the patient model with file/ID/passport metadata.
- Add identifier masking policy.
- Add backend authorization/index tests for identifier search.

### Sprint 2: 10 working days

- Implement global server-side identifier search.
- Display file number across patient, appointment, and record surfaces.
- Add edit/create validation.
- Add accessibility and end-to-end tests for search and patient identification.
- Define storage and security requirements for the offline phase.

### Sprint 3: 10 working days

- Implement the production service worker and PWA shell.
- Add backend capability discovery.
- Define idempotency keys and revision preconditions.
- Create the offline queue technical prototype with one low-risk endpoint.

---

## Cross-cutting acceptance and testing requirements

Every new feature must include:

- Unit tests for business rules and data mapping.
- Component tests for errors, loading, disabled, and retry states.
- API contract tests for success, validation, authorization, and conflict paths.
- Authorization tests for every professional role and cross-practice access.
- Audit-log assertions for sensitive or irreversible actions.
- Accessibility checks for keyboard, labels, focus, status, and contrast.
- Responsive checks for desktop, tablet, and mobile sizes.
- Performance checks for searches, large lists, upload previews, and synchronization.
- A rollback plan and feature flag for high-risk clinical/payment features.

## Risks requiring explicit decisions

| Risk | Decision needed |
| --- | --- |
| Offline clinical writes | Which operations are safe to queue, and which require live server validation? |
| Conflict model | Entity revision/ETag strategy and automatic merge policy. |
| Backup scope | Local-only draft/configuration backups versus full server clinical-data exports. |
| Token storage | Whether the backend can support secure HTTP-only cookie sessions. |
| Payment provider | Provider, merchant model, supported wallets, and settlement/reconciliation requirements. |
| Private cloud model | Dedicated bucket/key, prefix isolation, or managed tenant storage. |
| Facial verification | Legal basis, consent, provider, bias testing, retention, and deletion. |
| Clinical forms | Existing required forms, signing rules, and PDF/legal retention requirements. |

## Suggested delivery KPIs

- Identifier search success and median response time.
- Percentage of appointments correctly categorized without override.
- Offline queue success, conflict, discard, and replay-duplication rates.
- Backup/restore success rate.
- Payment checkout conversion and reconciliation discrepancy rate.
- Clinical-form completion time and abandonment rate.
- Upload/crop failure rate by browser and file type.
- Security authorization-test pass rate and audit completeness.
- Production build/test success rate and lead time to recovery.

## Roadmap ownership

The following owners should be assigned before implementation begins:

- **Product owner:** scope, clinical workflow, priority, and acceptance.
- **Frontend lead:** Doctor Portal UI and client-side data handling.
- **Backend lead:** API contracts, authorization, idempotency, and persistence.
- **Clinical safety lead:** documentation, prescription, AI, and verification workflows.
- **Security/privacy owner:** POPIA, identity, backups, storage, and audit requirements.
- **Infrastructure owner:** private cloud, backup, restore, and disaster recovery.
- **QA owner:** release criteria, browser/device matrix, and end-to-end scenarios.

