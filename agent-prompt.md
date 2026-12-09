Learnova — Antigravity Implementation Task
Authentication, Contact Delivery, Public Navigation & UI Corrections
Target repository: Rao-Waleed-Nadeem/Learnova
Target branch: merging
Branch commit inspected: 2a6a842bda9dbdb6e123c5e120756cb5393ff05f
Task type: Existing-system correction and integration — NOT a rewrite
Execution rule: Implement the complete task, test it, fix failures, and repeat until every acceptance criterion below passes.
0. Mandatory operating instructions
You are working inside the existing Learnova repository on branch merging. First inspect the live working tree and current branch. The GitHub snapshot above is a reference point; the local checkout may contain newer uncommitted changes. Do not overwrite or discard them.
0.1 Non-negotiable preservation rules
1. Do not redesign or rewrite the whole authentication system.
2. Do not replace the existing React application, FastAPI backend, Express frontend server, API client, router, Docker topology, or PostgreSQL persistence.
3. Do not change unrelated portal functionality, adaptive learning, assessments, gamification, analytics, AI workflows, course management, or existing visual design.
4. Preserve the existing API contracts unless a change is genuinely required. If an API contract changes, update every caller, schema, test, and relevant documentation together.
5. Do not create mock success states, fake OAuth, fake email delivery, fake users, hard-coded demo passwords, or frontend-only authorization.
6. Do not silently delete existing logic. Before changing a file, understand its responsibilities and all callers.
7. Do not add new dependencies unless the existing stack cannot safely implement the requirement. Explain why any dependency is necessary.
8. Do not commit secrets, passwords, Google client secrets, SMTP credentials, access tokens, or real .env files.
9. Do not claim a task is complete because the UI looks correct. Verify actual backend behavior and runtime delivery.
10. Keep all changes on merging. Do not merge into main, force-push, or rewrite Git history.
0.2 Required initial inspection
Before editing:
- Run git status --short and preserve every pre-existing modification.
- Confirm git branch --show-current is merging.
- Read .agents/PROJECT_OVERVIEW.md and relevant .agents/rules/ files, especially architecture.md, frontend.md, backend.md, security.md, coding-standards.md, and testing.md.
- Inspect the current versions of:
  - frontend/src/pages/auth/AuthPage.tsx
  - frontend/src/pages/public/ContactPage.tsx
  - frontend/src/pages/public/LandingPage.tsx
  - frontend/src/pages/student/ProfileSettingsPage.tsx
  - frontend/src/services/api/authApi.ts
  - frontend/server.ts
  - frontend/vite.config.ts
  - frontend/Dockerfile
  - backend/app/api/v1/endpoints/auth.py
  - backend/app/services/auth_service.py
  - backend/app/schemas/auth.py
  - backend/app/core/config.py
  - role/user seed or bootstrap code and relevant tests
  - docker-compose.yml and .env.example (if present)
  - frontend/src/App.tsx and route parsing/navigation helpers.
- Search for every reference to contact email delivery, role/demo buttons, Google authentication, password change, landing/public route, and auth route.
- Establish the current test/build baseline before changing code.
If the current implementation differs from the inspected snapshot, follow the current working tree and adapt this specification without damaging newer work.
1. Issue 1 — Contact form emails are not reaching the Learnova owners
1.1 Required outcome
When a visitor submits the Contact form, the message must be delivered by a real configured email provider to all three Learnova owner inboxes:
- rao.waleed.nadeem@gmail.com
- zainmaqsood449@gmail.com
- haseebhamza789@gmail.com
All three are recipients of the same inquiry. The visitor's email address must be used as Reply-To, so an owner can reply directly to the visitor.

The form must not report that an email was delivered when it was only saved locally or queued.
1.2 Existing behavior to investigate
The inspected frontend/server.ts currently contains:
- getContactRecipient() returning one address from CONTACT_RECIPIENT_EMAIL, with a fallback to zainmaqsood449@gmail.com.
- deliverContactEmail(...) supporting Nodemailer SMTP and Resend.
- SMTP credentials read from GMAIL_APP_PASSWORD / SMTP_PASS; sender identity read from GMAIL_USER / SMTP_USER.
- Resend uses one recipient.
- If no provider credentials exist, the submission is persisted locally and returns queued_locally.
- POST /api/contact returns success: true even when emailDelivered is false.
- flushQueuedContactSubmissions() retries queued records at server startup.
- Docker Compose currently passes BACKEND_URL to the frontend but does not explicitly pass the contact mail configuration.
Do not assume the mail code is absent. Trace why delivery currently fails in the actual runtime.
1.3 Implementation requirements
A. Multiple recipients
- Replace the single-recipient assumption with a validated recipient-list configuration.
- Recommended environment variable: CONTACT_RECIPIENT_EMAILS.
- Its default for this project must include the three addresses listed above.
- Parse comma-separated values, trim whitespace, lowercase for normalization, validate each address, remove duplicates, and reject an empty recipient list.
- Keep backward compatibility with CONTACT_RECIPIENT_EMAIL only if useful for existing deployments, but the three project owner addresses must remain the effective default.
- For Nodemailer, pass to as the complete recipient array (or a safely joined equivalent).
- For Resend, pass to: [ ...all three recipients ].
- Do not expose recipient configuration to the browser.
- Do not put the visitors' email in to; use it in replyTo / reply_to.
B. SMTP configuration and delivery
- Use the existing Nodemailer implementation unless a verified defect requires a small correction.
- Support Gmail SMTP with an App Password, not the owner's normal Google account password.
- Preserve configurable SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS (and current legacy GMAIL_USER / GMAIL_APP_PASSWORD aliases if needed).
- Ensure the SMTP sender (from) is the authenticated mailbox, not an arbitrary visitor-controlled address.
- Ensure replyTo is the visitor's validated email.
- Handle SMTP port/security correctly: implicit TLS for port 465; STARTTLS-compatible configuration for port 587.
- Add a bounded connection/greeting/socket timeout so a request cannot hang indefinitely.
- Log provider failure with a safe error message and reference ID. Never log SMTP passwords, full credentials, or unnecessary visitor message content.
- Verify the SMTP connection/configuration at runtime through a safe test or diagnostic path; do not create a public endpoint that leaks secrets.
C. Resend fallback
- Preserve Resend support if it already exists.
- Deliver to all three owners.
- Use the correct reply_to property.
- Treat provider HTTP errors, malformed responses, and missing message IDs as failure.
- Do not call it delivered unless the provider confirms acceptance.
D. Honest submission status
- Keep durable/local persistence and retry behavior if it is useful, but make the state explicit.
- sent means the configured provider accepted the email.
- queued_locally means persisted but not yet delivered.
- failed means delivery was attempted and failed.
- The UI must not tell the visitor “email sent/delivered” when status is queued_locally or failed.
- If the form submission is safely persisted but delivery is queued, show a clear confirmation that the inquiry was received and is awaiting email delivery; do not misrepresent delivery.
- If persistence also fails, return an appropriate server error and do not show a success receipt.
- Keep the reference ID for support and logs.
- Ensure retrying queued submissions does not duplicate a message after a confirmed send. If the provider/API supports idempotency, use it. Otherwise update the persisted status immediately after a confirmed provider response and avoid parallel duplicate processing.
- Do not expose an unauthenticated GET /api/contact endpoint containing visitors' names, email addresses, and messages. Review the current endpoint. If it is only used for tests/local diagnostics, restrict it to test/development or proper administrator authorization. Do not break tests without replacing them with safe coverage.
E. Docker and environment wiring
- Add the required non-secret mail environment variables to docker-compose.yml frontend service using ${VARIABLE:-} pass-through where appropriate.
- Keep actual credentials in the root .env file, which must remain gitignored.
- Update .env.example with variable names and safe placeholders only.
- Document that Gmail requires a Google App Password with 2-Step Verification enabled.
- Confirm the frontend container can see the configured variables at runtime. Rebuild/recreate the frontend container after environment changes.
- Do not add SMTP credentials to Vite VITE_* variables; these are public browser variables.
F. Contact form UI
- Preserve current form validation and visual design.
- Use the returned emailDelivery status to show truthful messaging.
- Do not claim email delivery based only on success: true.
- Keep visitor data escaped in HTML email content (the existing escapeHtml helper should remain in use).
1.4 Acceptance tests for Issue 1
Add/update automated tests that verify:
1. Recipient parsing returns exactly the three owner addresses by default.
2. Comma-separated configured recipients are trimmed, validated, and deduplicated.
3. SMTP receives all three recipients.
4. Resend receives all three recipients.
5. Visitor email is set as Reply-To, not as the recipient.
6. Provider success returns sent / emailDelivered: true.
7. Missing credentials returns queued_locally / emailDelivered: false.
8. Provider failure returns failed / emailDelivered: false.
9. Invalid form data is rejected.
10. Message HTML is escaped.
11. A queued submission can be retried and becomes sent after provider success.
12. No public endpoint leaks contact submission PII.
13. The frontend receipt renders the correct message for sent vs queued vs failed.
Use mocked SMTP/Resend transports in automated tests; do not send real emails from the test suite.

Manual runtime verification is mandatory: submit one test inquiry in the running Docker application and confirm that all three inboxes receive it. Record the reference ID and the observed result. Do not claim real delivery based only on mocked tests.
2. Issue 2 — Remove the Contact page service-health/security status strip
Required outcome
On the public Contact page, remove the visible strip/cards/text that display:
- 6/6 Services Healthy
- Private & Encrypted
The user does not want these items shown on the Contact page.

Implementation guidance:
- Search the complete ContactPage.tsx for both exact strings and the components/variables rendering them.
- Remove the associated visible UI, including any now-unused icons, derived variables, imports, or props if they become unused.
- Do not remove actual backend health checks, health endpoints, admin system-health screens, encryption, security controls, or monitoring.
- Do not remove health status from the Administrator portal.
- Do not remove unrelated Contact page content.
- Check desktop, tablet, and mobile layouts for leftover empty spacing.
Acceptance:
- Neither exact phrase is visible anywhere on the Contact page at any responsive width.
- Existing Admin System Health functionality remains intact.
- TypeScript/lint passes with no unused imports or variables.
3. Issue 3 — Use general email placeholders on Sign In and Create Account
Required outcome
Replace the Learnova-specific email examples with a normal general email example.

Use:
- Sign In placeholder: name@gmail.com
- Create Account placeholder: name@gmail.com
Also change labels and validation copy that incorrectly imply a university-only email, where appropriate:
- University Email → Email Address
- “university email” in the sign-in required-field message → “email address”
- The page subtitle may say “email address” or “email” rather than institutional email.
Important:
- This is a placeholder/wording correction, not an email-domain restriction.
- Do not add a Gmail-only validation rule.
- Do not reject outlook.com, yahoo.com, institutional domains, or other valid email providers.
- Preserve Pydantic EmailStr / current backend validation.
- Do not change existing account emails or migrate database users.
Acceptance:
- No name@learnova.edu placeholder remains on either auth form.
- Any legitimate email domain can still register/sign in if the account is valid.
4. Issue 4 — Keep “or with email” on one line
On the Sign In / Create Account auth divider:
- Keep the phrase or with email on a single line at all supported viewport widths.
- Use whitespace-nowrap on the phrase.
- Ensure the divider's horizontal lines flex/shrink correctly around it.
- Avoid overflow on narrow mobile screens.
- Preserve the existing typography, colors, and divider design.
Acceptance:
- The phrase never wraps into two lines at mobile, tablet, or desktop widths.
- No horizontal page overflow is introduced.
5. Issue 5 — Disable clipboard copy/paste actions in password fields
Scope
Apply the requested clipboard restrictions to password inputs in:
1. Sign In password field.
2. Create Account password field.
3. Create Account confirm-password field.
4. Password change / update-password fields in the student Profile Settings page.
5. Any shared password field used by the profile/password update flow, if that is where the real input is implemented.
Search for all password input elements, not only the named files. Confirm whether teacher/admin profile security pages share the same component or have separate password inputs; apply consistently to the password-change inputs that exist in the profile section.
Required behavior
For each relevant password input, prevent:
- copy
- cut
- paste
- context-menu actions that expose clipboard operations (where appropriate)
- drag/drop text insertion into the password input
Use React event handlers (onCopy, onCut, onPaste, onContextMenu, onDrop) and prevent the relevant default behavior. Add a small reusable helper/component only if that reduces duplication without creating a risky refactor.

Additional details:
- Do not prevent normal typing, keyboard navigation, password visibility toggle, browser form submission, or screen-reader access.
- Do not disable clipboard actions for email, name, message, or unrelated text fields.
- Keep password managers/autofill behavior functional unless a specific event must be blocked; do not set autocomplete="off" blindly.
- Keep existing show/hide password controls.
- Add appropriate autoComplete values (current-password, new-password) to help browsers identify fields correctly.
- Ensure input type switching between password and text does not bypass the handlers.
- Do not claim this is a security boundary: clipboard blocking is a UX restriction and cannot stop browser extensions, developer tools, or all operating-system-level copying. Server-side password security remains authoritative.
Acceptance:
- Manual browser test confirms Ctrl/Cmd+C, Ctrl/Cmd+X, Ctrl/Cmd+V, right-click paste, and drag/drop do not insert/copy password text in the targeted fields.
- Typing, show/hide, submit, validation, and password update continue working.
- Existing password update API and hashing behavior remain unchanged.
6. Issue 6 — Separate Student, Teacher, and Administrator sign-in paths safely
6.1 Required outcome
The current auth page has three “Quick Demo One-Click Fill” buttons for Student, Teacher, and Admin. They fill hard-coded demo accounts such as student@learnova.edu, teacher@learnova.edu, and admin@learnova.edu with demo passwords.

Replace this misleading demo-account mechanism with a clear role-aware sign-in experience for:
- Student
- Teacher
- Administrator
The user should be able to choose the portal/role they intend to access before submitting credentials. The visual design should match the current Learnova theme.

This is not permission to trust the role selected by the browser. The server/database remains the source of truth for account roles.
6.2 Admin allowlist
The only administrator email addresses permitted for Learnova administrator login are:
- rao.waleed.nadeem@gmail.com
- zainmaqsood449@gmail.com
- haseebhamza789@gmail.com
Requirements:
- Normalize email addresses with trim + lowercase before comparison.
- Put this allowlist in backend configuration/environment configuration, with the three addresses as the project default if no environment override is provided.
- Never rely only on frontend checks.
- A non-allowlisted email must never enter the Administrator portal.
- A role value supplied by the browser must never promote a user.
- Verify that each allowlisted account exists and has the canonical administrator role in the database/bootstrap process. If an account is missing or has a different role, do not silently auto-promote it during ordinary login. Report the provisioning requirement clearly and document the safe one-time admin bootstrap path.
- Existing RBAC authorization checks must remain authoritative after login.
6.3 Role-aware login flow
Recommended flow:
1. User chooses Student, Teacher, or Administrator on the auth page.
2. User enters a general email address and password.
3. Frontend submits credentials plus the intended portal role (if the API contract is extended).
4. Backend authenticates email/password exactly as it currently does.
5. Backend loads the user's actual persisted role.
6. Backend compares the requested portal role with the actual role.
7. If roles do not match, return a generic, safe access error; do not issue a role-mismatched session or route to the wrong portal.
8. If Administrator was selected, additionally verify the email is in the configured administrator allowlist and the database role is administrator.
9. If the account is inactive, retain the current inactive-account rejection behavior.
10. On success, route by the server-returned user.role, not by the selected frontend tab.
If the team decides not to change the login API, the frontend may use the selected role only to choose the expected portal, then compare it with the server-returned role before routing. However, backend enforcement is preferred and required for the Administrator allowlist.
6.4 Registration
- Public self-registration remains Student-only, as currently documented by UserRegisterRequest.
- Do not allow users to select Teacher or Administrator during public registration.
- Do not add a role field to registration that can escalate privileges.
- Teacher accounts must be created/provisioned through the existing authorized admin/institutional process.
- Google auto-provisioning must remain Student-only for new accounts.
6.5 Remove demo credential exposure
- Remove the “Quick Demo One-Click Fill” UI and fillDemoAccount function.
- Remove hard-coded demo emails/passwords from the production auth page.
- Do not replace them with another set of fake credentials.
- If demo accounts are needed for local development, keep them in a separate explicit development-only seed/test mechanism and never show them in production UI.
- Ensure no real admin password is committed or documented.
6.6 Role-specific UX
- Use a compact, accessible role selector (tabs/segmented control/cards) that fits the existing auth layout.
- Make the currently selected role visually obvious.
- Include a short helper line, for example:
  - Student: “Access your learning dashboard”
  - Teacher: “Access your teaching workspace”
  - Administrator: “Access platform administration”
- Keep the role selector responsive.
- Keep Create Account Student-only; do not imply teacher/admin self-registration is available.
- Error messages should be clear but must not reveal whether an email address exists or expose account internals.
6.7 Tests
Add tests for:
- Student selecting Student with a student account succeeds.
- Teacher selecting Teacher with a teacher account succeeds.
- Administrator selecting Administrator with an allowlisted administrator account succeeds.
- Student account selecting Teacher is rejected.
- Teacher account selecting Administrator is rejected.
- Non-allowlisted email selecting Administrator is rejected.
- Allowlisted email whose DB role is not administrator is rejected.
- Browser-supplied role cannot change persisted role or JWT role.
- Public registration always creates Student.
- Existing admin/teacher/student RBAC tests continue passing.
- Successful login still returns the same canonical user role and routes to the correct portal.
7. Issue 7 — Add a Back to Landing Page button to Sign In and Create Account
Required outcome
Add a visible, accessible “Back to Home” / “Back to Landing Page” control on both Sign In and Create Account states.

Placement:
- Put it in a suitable top-left/top area of the auth card/page, without covering the image, form, or responsive content.
- Use the existing Learnova theme, typography, icon style, and button/link patterns.
- Prefer a subtle secondary/ghost button with a left-arrow icon.
- Keep it visible on desktop and mobile.
Behavior:
- Navigate to the public landing route using the existing router/navigation mechanism.
- Do not use a hard-coded full page reload if the app's existing navigation helper can handle it.
- If the user is already authenticated, do not let this control expose the public landing page; route them to their role's home portal.
- Preserve browser history behavior and ensure the back action does not create a navigation loop.
Acceptance:
- Works from Sign In and Create Account.
- Works on mobile and desktop.
- Correctly returns to landing for unauthenticated users.
- Authenticated users are routed to their own role home instead of public landing.
8. Issue 8 — Landing page must not appear after a user signs in
Required outcome
The public marketing Landing page should be visible to signed-out visitors. After successful authentication, the user must enter the correct role portal and must not be left on or redirected back to the public landing page.

This must also work after browser refresh/reload when the session is still valid.
Existing behavior to investigate
The inspected App.tsx initializes isRootPath from /, /landing, /public, then initializes portalMode to public for those paths before the asynchronous auth check completes. That may allow a valid signed-in user who opens / or refreshes the root path to briefly or permanently see the public landing page unless the auth-restoration flow resolves it correctly.

Do not make a superficial redirect that breaks public pages or sign-out behavior.
Implementation requirements
1. Trace the complete isAuthChecking lifecycle, refresh-token restoration, stored-user validation, onAuthSuccess, global sign-out, URL parsing, and route rendering.
2. During auth restoration, avoid rendering the public landing page for a session that is being validated. Use a consistent loading/splash state if needed.
3. Once authentication is confirmed:
   - Student → Student dashboard/default student route.
   - Teacher → Teacher overview/default teacher route.
   - Administrator → Admin dashboard/default admin route.
4. On successful sign-in or Google sign-in, use the server-returned role to navigate immediately to the corresponding portal.
5. If an authenticated user manually navigates to /, /landing, or /public, redirect them to their role home.
6. If a user signs out, clear authenticated session state and then show the public landing page as intended.
7. Keep public About and Contact pages available to signed-out visitors.
8. Preserve deep links to authorized portal pages after refresh where valid. If a deep link is not authorized, route to the correct home/access-denied behavior.
9. Avoid redirect loops and avoid flicker where the landing page appears briefly before the role dashboard.
10. Keep server-side auth/session restoration authoritative; do not rely only on a stale localStorage user object.
Acceptance tests
- Signed-out visitor opening / sees Landing.
- Signed-out visitor opening /contact sees Contact.
- Student signs in and is routed to Student portal.
- Teacher signs in and is routed to Teacher portal.
- Administrator signs in and is routed to Admin portal.
- Authenticated student opening / is routed to Student home without rendering Landing.
- Authenticated teacher opening /landing is routed to Teacher home.
- Authenticated administrator refreshing / is routed to Admin home.
- Signing out from each role returns to public Landing.
- Invalid/expired session does not trap the visitor in a loading state.
- No infinite route loop or visible landing-page flash occurs.
9. Issue 9 — Implement real Google Sign-In correctly
9.1 Critical current defect
The inspected AuthPage.tsx has a real Google Identity Services script integration when VITE_GOOGLE_CLIENT_ID exists, but it also opens a custom modal when the client ID is missing. That modal constructs a credential like:

dev-google-token:<email>:<name>

The inspected backend auth_service.py currently supports this development token and _resolve_google_profile() decodes JWT claims without verifying the signature. It may also use fallback email/name fields supplied by the client.

This is not real Google authentication and must not be accepted in production. A client-created string or unverified JWT payload is not proof of Google identity.
9.2 Required production flow
Implement the official Google Identity Services sign-in flow correctly:
1. Configure a Google OAuth 2.0 Web application client in Google Cloud Console.
2. Configure authorized JavaScript origins for the actual Learnova development and production domains.
3. Configure VITE_GOOGLE_CLIENT_ID in the frontend build/runtime environment as a public client ID (not a client secret).
4. Load the official Google Identity Services script once; avoid duplicate script insertion and repeated initialization.
5. Render a real Google sign-in button or invoke the supported GIS prompt/button flow.
6. Receive Google's credential ID token.
7. Send only that credential to the FastAPI /api/v1/auth/google endpoint.
8. Backend must cryptographically validate the ID token using a maintained Google authentication library or Google's official token verification mechanism.
9. Validate at minimum:
   - signature
   - issuer
   - audience equals configured GOOGLE_CLIENT_ID
   - expiration
   - subject (sub)
   - email exists
   - email_verified is true
10. Do not trust email, full_name, or avatar_url supplied independently by the browser. Use claims from the verified token.
11. Do not accept the dev-google-token: credential in production. Prefer removing this shortcut entirely from the public API; if retained for automated tests, it must be explicitly gated to test-only configuration and impossible to enable in production.
12. Invalid, expired, wrong-audience, unverified-email, or forged tokens must return 401/403 and must not create a user or session.
13. Do not expose Google client secrets in the frontend. GIS ID-token validation requires the client ID/audience, not a browser-embedded secret.
9.3 Account/role handling
- A first-time Google sign-in may auto-provision a Student account only, consistent with the existing auth service design.
- If the Google email already belongs to a Student, Teacher, or Administrator account, authenticate that existing account without changing its role.
- Do not auto-promote an existing user based on a Google email or selected role.
- For an existing administrator account, enforce the same administrator allowlist and database role rules described in Issue 6.
- Google authentication must create the existing secure UserSession, issue the existing access token, and set the existing refresh cookie.
- Preserve audit events for successful and denied Google sign-in.
- Use verified Google profile data for name/avatar only when appropriate; do not overwrite user-edited profile values without an explicit policy.
9.4 Frontend behavior
- Remove the custom email/name “Google account selector” modal and all UI that simulates Google authentication.
- If VITE_GOOGLE_CLIENT_ID is missing, disable/hide the Google button and show a clear configuration message or keep it disabled; never fall back to fake authentication.
- Show loading state while the real Google credential is being verified by FastAPI.
- Show safe errors if Google rejects the login or backend verification fails.
- Prevent multiple simultaneous Google submissions.
- Ensure the normal email/password form continues to work when Google is unavailable.
- Ensure the Google button is accessible and styled consistently with Google branding requirements.
- Remove dead state/functions/imports left by the mock modal.
- Ensure Google GIS script lifecycle is correct across React mount/unmount and auth mode changes.
9.5 Backend configuration and tests
- Add GOOGLE_CLIENT_ID to backend settings.
- Pass the same public client ID to the backend container via Docker Compose environment variables.
- Add the selected Google token verification dependency only if not already installed.
- Add tests for valid token, invalid signature, wrong audience, expired token, wrong issuer, unverified email, missing email, replay/invalid credential, and provider verification errors.
- Mock the verifier in unit tests; do not call Google from automated tests.
- Test that a forged dev-google-token: payload cannot authenticate in production configuration.
- Test that a new valid Google user is Student and that an existing teacher/admin keeps their role.
- Test that invalid Google credentials do not create a user, profile, session, or audit success event.
- Document Google Cloud Console setup and the exact environment variables in .env.example and the relevant README/deployment instructions.
10. Cross-cutting security and quality requirements
1. All role authorization remains enforced in FastAPI and the database.
2. Frontend route guards are UX only, never the security boundary.
3. Never store SMTP credentials, Google client secrets, or private keys in VITE_* variables.
4. Do not log passwords, bearer tokens, refresh tokens, raw Google ID tokens, or mail credentials.
5. Keep password hashing and refresh-token rotation unchanged unless a test demonstrates a defect.
6. Preserve CSRF/cookie protections and same-origin API proxy behavior.
7. Do not break the existing Docker Compose service names or PostgreSQL volume.
8. Ensure mail variables are available to the Express frontend service, and Google verification settings are available to FastAPI.
9. Keep .env ignored by Git; update .env.example only.
10. Keep the UI responsive and consistent with Learnova's existing theme.
11. Do not introduce fake data to make tests pass.
12. Do not change unrelated user profiles, seeded curriculum, assessment logic, or gamification logic.
11. Required file areas to inspect/change
This is a search guide, not permission to modify every listed file. Change only what the implementation actually requires.
Concern	Likely files
Contact delivery	frontend/server.ts, frontend/src/pages/public/ContactPage.tsx, docker-compose.yml, .env.example, frontend server tests
Contact privacy	frontend/server.ts (GET /api/contact) and its tests
Contact UI status strip	frontend/src/pages/public/ContactPage.tsx
Auth placeholders/divider	frontend/src/pages/auth/AuthPage.tsx
Clipboard prevention	AuthPage.tsx, ProfileSettingsPage.tsx, any shared password component
Role-specific login	AuthPage.tsx, authApi.ts, backend/app/schemas/auth.py, backend/app/api/v1/endpoints/auth.py, backend/app/services/auth_service.py, backend/app/core/config.py, role/bootstrap code, tests
Back-to-home button	AuthPage.tsx, existing navigation callback/router integration in App.tsx
Landing/auth routing	App.tsx, route parsing/navigation helpers, auth restoration tests
Google Sign-In	AuthPage.tsx, authApi.ts, backend auth endpoint/service/schema/config, backend dependencies, Docker Compose, .env.example, tests/docs


Do not assume the likely files are the only files. Search for all call sites before changing a shared contract.
12. Required implementation sequence
Work in small, verifiable stages. Do not make all nine changes in one unreviewed rewrite.
Stage 0 — Baseline and map
- Inspect current working tree, source rules, route flow, tests, Docker setup, and relevant components.
- Record existing test/build commands and baseline outcomes.
- Identify the exact files and call sites to change.
- Do not edit until the map is clear.
Stage 1 — Safe visual corrections
- Issue 2: remove Contact status strip.
- Issue 3: general email placeholders and labels.
- Issue 4: one-line auth divider.
- Issue 7: Back to Home control.
- Add/adjust frontend tests and run them.
Stage 2 — Password clipboard restrictions
- Implement event handling on all relevant password fields.
- Add manual/browser tests and preserve normal password functionality.
Stage 3 — Contact delivery
- Implement multiple recipients, environment wiring, honest delivery states, secure contact endpoint access, and tests.
- Verify Docker environment variables.
- Perform real end-to-end delivery to all three owners before marking complete.
Stage 4 — Role-aware sign-in
- Implement role selector and server-side validation.
- Enforce administrator allowlist and verify admin account provisioning.
- Remove demo credential autofill UI.
- Add backend and frontend tests.
Stage 5 — Authenticated landing-page routing
- Fix auth restoration and route resolution without breaking public routes or sign-out.
- Add role-by-role reload/deep-link tests.
Stage 6 — Real Google authentication
- Implement verified Google ID-token validation end-to-end.
- Remove fake modal/dev-token production path.
- Configure Docker/env/docs.
- Add security-focused tests.
Stage 7 — Full regression and runtime verification
- Run all frontend and backend tests.
- Run lint/type checks/build.
- Rebuild/recreate Docker services where needed.
- Test the real app in browser.
- Test all three role paths, Google sign-in, contact email delivery, and sign-out.
- Fix every regression and repeat until green.
13. Definition of Done — all must pass
Contact
- [ ] Contact form submits successfully.
- [ ] All three owner addresses receive the same real inquiry.
- [ ] Reply-To is the visitor's address.
- [ ] Provider failure/queued status is not shown as delivered.
- [ ] Queued retry works without obvious duplicate sending.
- [ ] Contact PII is not publicly exposed through GET.
- [ ] SMTP/Resend secrets remain server-side and out of Git.
Contact page
- [ ] 6/6 Services Healthy removed.
- [ ] Private & Encrypted removed.
- [ ] Admin health/security features remain intact.
Auth UI
- [ ] Sign-in placeholder is name@gmail.com.
- [ ] Create-account placeholder is name@gmail.com.
- [ ] Generic valid email providers remain accepted.
- [ ] or with email stays on one line at all sizes.
- [ ] Back to Home works on Sign In and Create Account.
- [ ] Demo credential buttons and hard-coded demo passwords are gone.
Password fields
- [ ] Copy/cut/paste/context menu/drop blocked on specified password fields.
- [ ] Typing, show/hide, autofill, submit, and update password still work.
- [ ] Password API/hash/session behavior is preserved.
Roles
- [ ] Student, Teacher, Administrator sign-in paths are distinct in the UI.
- [ ] Server validates actual persisted role.
- [ ] Only the three specified emails can use the Administrator path, and they must have the administrator DB role.
- [ ] No client-side role escalation is possible.
- [ ] Public registration remains Student-only.
- [ ] Correct role portal opens after sign-in.
Landing routing
- [ ] Signed-out visitors see Landing.
- [ ] Authenticated users never see Landing after auth restoration.
- [ ] Root refresh routes to the correct portal.
- [ ] Sign-out returns to Landing.
- [ ] No landing flicker or redirect loop.
Google
- [ ] Real Google Identity Services credential flow works with configured client ID.
- [ ] Backend validates signature, issuer, audience, expiry, subject, and verified email.
- [ ] Forged/unverified tokens are rejected.
- [ ] No fake Google modal or production dev token path remains.
- [ ] New Google users become Students only.
- [ ] Existing account role is preserved.
- [ ] Existing session, refresh cookie, and audit behavior remain correct.
Engineering
- [ ] Frontend tests pass.
- [ ] Backend tests pass.
- [ ] Lint/type-check/build pass.
- [ ] Docker Compose builds and starts successfully.
- [ ] No secrets committed.
- [ ] No unrelated functionality regressed.
- [ ] Git diff reviewed; only relevant files changed.
- [ ] Work remains on branch merging.
14. Final report required from Antigravity
When finished, provide a concise but complete report containing:
1. Each issue (1–9) and its final status.
2. Exact files changed and why.
3. Any API/schema/configuration changes.
4. New environment variables and where they must be configured.
5. Tests/commands run and actual pass/fail counts.
6. Docker commands used and observed service health.
7. Real contact email delivery verification results for all three recipients (do not claim success without checking).
8. Real Google sign-in verification result (do not claim success without a configured Google client and actual test).
9. Any remaining manual setup required from the project owners.
10. Any known limitation or unresolved issue.
11. A brief review of the final git diff.
Do not stop after editing the first issue. Do not mark the task complete while any acceptance checkbox remains unchecked. If a real external credential or owner action is unavailable, implement the code safely, clearly mark the external verification as blocked, and state exactly what configuration/action is required. Never fabricate a successful test.