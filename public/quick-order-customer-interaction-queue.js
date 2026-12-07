/* Queues rapid ingredient taps until the original bowl animations and live menu are ready. */
(() => {
  const queue = [];
  let active = false;
  let packPending = false;
  let menuReady = false;

  const closeBuilderReceipt = () => {
    document.querySelector("#receipt")?.classList.remove("open");
    document.querySelector("#scrim")?.classList.remove("open");
  };

  const replay = (element) => {
    if (!element) return;
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
    Object.defineProperty(event, "__usbQueuedReplay", { value: true });
    element.dispatchEvent(event);
    if (element.id === "pack") window.setTimeout(closeBuilderReceipt, 0);
  };

  const finishCurrent = () => {
    active = false;
    if (queue.length) {
      runNext();
      return;
    }
    if (packPending) {
      packPending = false;
      replay(document.querySelector("#pack"));
    }
  };

  const runNext = () => {
    if (active || !menuReady || queue.length === 0) return;
    active = true;
    const id = queue.shift();
    const button = [...document.querySelectorAll(".pick")].find((item) => item.dataset.id === id);
    if (!button) {
      finishCurrent();
      return;
    }
    replay(button);
    // The dressing bottle squeeze is longer than the bowl ingredient animation.
    const delay = button.closest("#sauces") ? 3500 : 1500;
    window.setTimeout(finishCurrent, delay);
  };

  document.addEventListener("click", (event) => {
    if (event.__usbQueuedReplay) return;
    const target = event.target instanceof Element ? event.target : null;
    const pick = target?.closest(".pick");
    if (pick) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (queue.length < 12) queue.push(pick.dataset.id);
      runNext();
      return;
    }
    const pack = target?.closest("#pack");
    if (pack && (active || queue.length)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      packPending = true;
      return;
    }
    if (pack) window.setTimeout(closeBuilderReceipt, 0);
  }, true);

  window.addEventListener("message", (event) => {
    const type = event.data?.type;
    if (type === "USB_QUICK_ORDER_MENU") {
      menuReady = true;
      runNext();
    }
    if (type === "USB_QUICK_ORDER_RESET" || type === "USB_QUICK_ORDER_LOAD") {
      queue.length = 0;
      packPending = false;
      closeBuilderReceipt();
    }
  });

  // The helper loads after the supplied builder's own message listener is installed.
  // Remove the old coral navigation row and keep only the bold help action.
  const navigation = document.querySelector("#nav");
  navigation?.querySelector(".links")?.remove();
  navigation?.querySelector(":scope > img")?.remove();
  // The customer chooses delivery details in the parent checkout dialog, not here.
  document.querySelector(".seg[aria-label='Order type']")?.remove();

  const style = document.createElement("style");
  style.textContent = `
    #nav { height:54px !important; background:transparent !important; color:var(--g) !important; justify-content:flex-end !important; padding:8px 28px 0 !important; gap:0 !important; box-shadow:none !important; }
    #nav::after { display:none !important; }
    #nav .links, #nav > img { display:none !important; }
    #how { color:var(--g) !important; min-height:42px !important; padding:0 10px !important; font-size:15px !important; font-weight:900 !important; }
    #how b { display:inline !important; font-weight:900 !important; }
    #how i { border-color:var(--g) !important; color:var(--g) !important; }
    #howpop { top:60px !important; right:18px !important; }
    @media (max-width:700px) {
      #nav { height:48px !important; padding:5px 12px 0 !important; }
      #how { font-size:14px !important; }
      #how b { display:inline !important; }
    }
  `;
  document.head.appendChild(style);

  window.parent.postMessage({ type: "USB_QUICK_ORDER_READY" }, window.location.origin);
})();
