(function (global) {
  "use strict";

  // How long a submenu stays open after the pointer leaves its group. The menu
  // relies on it so the pointer can cross the gap between a group and its
  // submenu, and so a quick slip off the group does not close it.
  const CLOSE_DELAY_MS = 150;

  // The menu nests, so intent keeps a chain of open submenus from the root to
  // the deepest one instead of a single open entry. `parentOf(entry)` names the
  // entry that owns an entry, and opening any row opens its whole chain. A
  // nested submenu is a DOM descendant of its parent's submenu, so the parent
  // has to stay open for the child to stay visible. `dismiss()` closes only the
  // deepest level, which makes repeated Escape walk out one level at a time.
  // Entering opens immediately, leaving schedules a close that entering again
  // cancels. Only one close is ever pending, keyed to the shallowest entry that
  // was left, because closing an ancestor closes everything deeper with it.
  // A leaf row is part of the chain, because entering one has to close the
  // deeper submenu, but it reveals nothing of its own: `ownsSubmenu(entry)`
  // tells the deepest entry that is a real level, so a leaf is never treated as
  // an open submenu. `apply(entry, isOpen)` is the only side effect, so the view
  // owns the DOM and this module stays testable without one.
  function createSubmenuController({
    apply,
    parentOf,
    ownsSubmenu,
    schedule,
    cancel,
    delay = CLOSE_DELAY_MS,
  } = {}) {
    let chain = [];
    let timer = null;
    let pending = null;

    function cancelPending() {
      if (timer !== null) {
        cancel(timer);
        timer = null;
      }
      pending = null;
    }

    function chainFor(entry) {
      const entries = [];
      for (let node = entry; node; node = parentOf ? parentOf(node) : null) {
        entries.unshift(node);
      }
      return entries;
    }

    function setChain(next) {
      for (let index = chain.length - 1; index >= 0; index -= 1) {
        if (!next.includes(chain[index])) {
          apply(chain[index], false);
        }
      }
      for (const entry of next) {
        if (!chain.includes(entry)) {
          apply(entry, true);
        }
      }
      chain = next;
    }

    function openNow(entry) {
      cancelPending();
      setChain(chainFor(entry));
    }

    function closeSoon(entry) {
      const index = chain.indexOf(entry);
      if (index === -1) {
        return;
      }
      if (pending !== null) {
        // An ancestor's close subsumes a deeper one; a deeper close never
        // replaces a shallower pending close. Leaving the same entry twice
        // schedules nothing new.
        if (chain.indexOf(pending) <= index) {
          return;
        }
        cancelPending();
      }
      pending = entry;
      timer = schedule(() => {
        const target = pending;
        timer = null;
        pending = null;
        const at = chain.indexOf(target);
        setChain(at === -1 ? chain : chain.slice(0, at));
      }, delay);
    }

    // The deepest entry of the chain that actually owns a submenu. A chain can
    // end in a leaf row, which is only there so entering it closes the deeper
    // level; a leaf is not a level of its own.
    function deepestLevel() {
      for (let index = chain.length - 1; index >= 0; index -= 1) {
        if (!ownsSubmenu || ownsSubmenu(chain[index])) {
          return index;
        }
      }
      return -1;
    }

    function dismiss() {
      cancelPending();
      const index = deepestLevel();
      if (index === -1) {
        return false;
      }
      setChain(chain.slice(0, index));
      return true;
    }

    function reset() {
      cancelPending();
      setChain([]);
    }

    return {
      closeSoon,
      current: () => chain[deepestLevel()] ?? null,
      dismiss,
      openNow,
      reset,
    };
  }

  const api = { CLOSE_DELAY_MS, createSubmenuController };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyMenuSubmenu = api;
  }
})(typeof window !== "undefined" ? window : undefined);
