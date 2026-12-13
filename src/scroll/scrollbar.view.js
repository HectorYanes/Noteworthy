(function (global) {
  "use strict";

  function install(host) {
    const model = global.noteworthyScrollbarModel;
    if (!host || !model) {
      return;
    }
    if (host.hasAttribute("data-scrollbar-ready")) {
      return;
    }

    const scroller = host.querySelector("[data-scroll-scroller]");
    const rail = host.querySelector(".scrollbar");
    const thumb = host.querySelector(".scrollbar-thumb");
    if (!scroller || !rail || !thumb) {
      return;
    }

    let fadeTimer;
    let drag;
    let pointerOverRail = false;

    // The thumb is positioned inside the rail, which is inset from the host, so
    // the track it travels is the rail's height, not the host's.
    function geometry() {
      return model.thumbGeometry({
        viewport: scroller.clientHeight,
        content: scroller.scrollHeight,
        scrollTop: scroller.scrollTop,
        track: rail.clientHeight,
      });
    }

    function recompute() {
      const size = geometry();
      if (!size) {
        thumb.style.height = "0px";
        thumb.style.transform = "translateY(0px)";
        return;
      }
      thumb.style.height = `${size.height}px`;
      thumb.style.transform = `translateY(${size.top}px)`;
    }

    function cancelFade() {
      clearTimeout(fadeTimer);
      fadeTimer = undefined;
    }

    function scheduleFade() {
      clearTimeout(fadeTimer);
      if (drag || pointerOverRail) {
        return;
      }
      fadeTimer = setTimeout(() => {
        host.classList.remove("is-scrolling");
      }, model.FADE_MS);
    }

    function activity() {
      host.classList.add("is-scrolling");
      scheduleFade();
    }

    function endDrag() {
      if (!drag) {
        return;
      }
      const pointerId = drag.pointerId;
      drag = undefined;
      host.classList.remove("is-dragging");
      global.document.documentElement.classList.remove("is-scrollbar-dragging");
      try {
        thumb.releasePointerCapture?.(pointerId);
      } catch {}
      scheduleFade();
    }

    scroller.addEventListener("scroll", () => {
      recompute();
      activity();
    });

    host.addEventListener("wheel", activity, { passive: true });

    rail.addEventListener(
      "wheel",
      (event) => {
        const before = scroller.scrollTop;
        scroller.scrollTop = before + event.deltaY;
        if (scroller.scrollTop !== before) {
          event.preventDefault();
        }
        activity();
      },
      { passive: false },
    );

    rail.addEventListener("pointerenter", () => {
      pointerOverRail = true;
      host.classList.add("is-scrolling");
      cancelFade();
    });

    rail.addEventListener("pointerleave", () => {
      pointerOverRail = false;
      scheduleFade();
    });

    thumb.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0) {
        return;
      }
      drag = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startTop: scroller.scrollTop,
      };
      cancelFade();
      host.classList.add("is-dragging");
      global.document.documentElement.classList.add("is-scrollbar-dragging");
      try {
        thumb.setPointerCapture?.(event.pointerId);
      } catch {}
      event.preventDefault();
    });

    thumb.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.pointerId) {
        return;
      }
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;
      const size = geometry();
      if (maxScroll <= 0 || !size) {
        return;
      }
      const travel = rail.clientHeight - size.height;
      if (travel <= 0) {
        return;
      }
      const delta = ((event.clientY - drag.startY) / travel) * maxScroll;
      scroller.scrollTop = Math.min(maxScroll, Math.max(0, drag.startTop + delta));
    });

    thumb.addEventListener("pointerup", endDrag);
    thumb.addEventListener("pointercancel", endDrag);

    if (typeof global.ResizeObserver === "function") {
      const observer = new global.ResizeObserver(recompute);
      observer.observe(scroller);
      const first = scroller.firstElementChild;
      if (first) {
        observer.observe(first);
      }
    }

    global.addEventListener("resize", recompute);

    // Content can change without a scroll: #notes and #preview are re-rendered
    // wholesale, and the textarea's value has no DOM mutation at all. Both make
    // the measured thumb geometry stale, so recompute on each kind of change.
    scroller.addEventListener("input", recompute);

    if (typeof global.MutationObserver === "function") {
      const mutationObserver = new global.MutationObserver(recompute);
      mutationObserver.observe(scroller, { childList: true, subtree: true });
    }

    // Measure before publishing readiness: if this throws, the native scrollbar
    // must stay visible instead of being hidden with no overlay to replace it.
    recompute();
    host.setAttribute("data-scrollbar-ready", "");
  }

  function installAll() {
    const doc = global?.document;
    if (!doc) {
      return;
    }
    for (const host of doc.querySelectorAll("[data-scrollbar]")) {
      install(host);
    }
  }

  const api = { install, installAll };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyScrollbarView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
