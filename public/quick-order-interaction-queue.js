/* Keeps the reference builder responsive when users tap through ingredients faster than its animations finish. */
(() => {
  const queue = [];
  let active = false;
  let packPending = false;

  const replay = (element) => {
    if (!element) return;
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
    Object.defineProperty(event, "__usbQueuedReplay", { value: true });
    element.dispatchEvent(event);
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
    if (active || queue.length === 0) return;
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
    }
  }, true);

  window.addEventListener("message", (event) => {
    const type = event.data?.type;
    if (type === "USB_QUICK_ORDER_RESET" || type === "USB_QUICK_ORDER_LOAD") {
      queue.length = 0;
      packPending = false;
    }
  });
})();
