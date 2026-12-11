# Browser verification — Lab 5 · Homework 1

Date: 2026-12-11 · Microsoft Edge (headless) · `npm run dev` in `server/` and `client/`, then `npm run check:browser`.

```
PASS  375px: no axe violation
PASS  375px: no sideways scrolling  (0px)
PASS  375px: targets at least 44px  (smallest 44px)
PASS  768px: no axe violation
PASS  768px: no sideways scrolling  (0px)
PASS  768px: targets at least 44px  (smallest 44px)
PASS  1440px: no axe violation
PASS  1440px: no sideways scrolling  (0px)
PASS  1440px: targets at least 44px  (smallest 44px)
PASS  the first reel plays by itself and only it  ([true,false,false,false])
PASS  its picture really advances
PASS  after one snap the second plays and the first is paused  ([false,true,false,false])
PASS  the feed snaps to a whole reel  (offset 0px)
PASS  signing is recorded
PASS  it is still signed after a reload
PASS  a second signature from the same browser is 409  (status 409)
PASS  with reduced motion nothing plays by itself
PASS  no console error or warning
```

Not covered: Lighthouse, other browsers, phones, screen readers.
