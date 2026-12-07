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

  // Keep the supplied coral navigation and Underground logo intact.
  // Delivery details are collected in the parent checkout dialog.
  document.querySelector(".seg[aria-label='Order type']")?.remove();

  // Restore the two-column toppings arrangement from the approved reference.
  // Lettuce spans the final row so the beans and chickpeas sit above it.
  const style = document.createElement("style");
  style.textContent = `
    .land #tops .row {
      display: grid !important;
      grid-template-columns: 150px 150px !important;
      grid-auto-flow: row !important;
      gap: 6px 18px !important;
      justify-items: center !important;
      align-items: start !important;
    }
    .land #tops .row .pick[data-id="lettuce"] {
      grid-column: 1 / 3 !important;
    }
  `;
  document.head.appendChild(style);

  window.parent.postMessage({ type: "USB_QUICK_ORDER_READY" }, window.location.origin);
})();
