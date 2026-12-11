# Browser verification — Lab 5 · Homework 3

Date: 2026-12-11 · Microsoft Edge (headless), two users · `npm run check:browser` in `local/` (production build, real server, Firebase Auth emulator, Pusher double, in-memory replica set).

```
PASS  no token and a bad token are 401  (401, 401)
PASS  signed out: no axe violation
PASS  no WebSocket before sign-in
PASS  Google sign-in works for two people
PASS  the other person gets all 20 messages live, in order
PASS  the sender sees each message once
PASS  exactly 1 WebSocket in each page after 20 messages  (created 1 and 1)
PASS  with messages: no axe violation
PASS  the second room gets its own messages only
PASS  switching rooms opens no new WebSocket
PASS  after a reload the history and the sign-in are still there
PASS  wide: the drawer is a side column without a toggle
PASS  narrow: the drawer is closed behind a toggle
PASS  375px, drawer closed: no axe violation
PASS  the toggle opens it and says so
PASS  375px, drawer open: no axe violation
PASS  Escape closes it and keeps the focus on the toggle
PASS  375px: no sideways scrolling, targets at least 44px  (0px, 44px)
PASS  375px: no axe violation
PASS  768px: no sideways scrolling, targets at least 44px  (0px, 44px)
PASS  768px: no axe violation
PASS  1440px: no sideways scrolling, targets at least 44px  (0px, 44px)
PASS  1440px: no axe violation
PASS  bubble text contrast is at least 4.5:1  (7.9:1)
PASS  signing out closes the WebSocket
PASS  no console error or warning
PASS  Lighthouse accessibility, mobile, signed in  (100)
PASS  Lighthouse accessibility, desktop, signed in  (100)
```

Not covered by this run: the deployed service (see [DEPLOY.md](DEPLOY.md) for the checks of https://two4520080-vuhoangan.onrender.com), other browsers, phones, screen readers.
