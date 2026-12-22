const decodedWindowImages = new Map();

function decodeWindowImage(url, image) {
  if (!decodedWindowImages.has(url)) {
    if (!image) {
      image = new Image();
      image.src = url;
    }
    const ready = image.decode().catch(() => {
      decodedWindowImages.delete(url);
    });
    decodedWindowImages.set(url, ready);
  }
  return decodedWindowImages.get(url);
}

// Keep the modal open for input and quest sequencing while its art is loading.
function prepareWindowAssets(root, signal) {
  const sources = new Set();
  const backgroundSelector = ".sf-paper, .sf-book, .sf-grant-slip";
  const artSelector = "img[src], " + backgroundSelector;
  const status = document.createElement("div");
  status.className = "window-loading-status";
  status.setAttribute("role", "status");
  status.textContent = "Загружаем окно…";
  status.hidden = true;
  root.append(status);
  let pending = 0;
  let focusedControl;

  function setLoading(loading) {
    status.hidden = !loading;
    root.toggleAttribute("data-window-loading", loading);
    if (loading) root.setAttribute("aria-busy", "true");
    else root.removeAttribute("aria-busy");
  }

  function wait(task) {
    if (signal.aborted) return;
    if (pending++ === 0) {
      focusedControl = root.contains(document.activeElement) ? document.activeElement : null;
      setLoading(true);
    }
    function done() {
      if (--pending === 0 && !signal.aborted) {
        setLoading(false);
        if (document.activeElement === document.body && focusedControl?.isConnected)
          focusedControl.focus({ preventScroll: true });
      }
    }
    task.then(done, done);
  }

  function track(url, image) {
    if (sources.has(url)) return;
    sources.add(url);
    wait(decodeWindowImage(url, image));
  }

  function scan() {
    if (signal.aborted) return;
    for (const element of root.querySelectorAll(artSelector)) {
      if (element.closest("[hidden], .hidden")) continue;
      if (element instanceof HTMLImageElement) {
        if (element.getAttribute("src")) track(element.src, element);
      } else {
        const match = getComputedStyle(element).backgroundImage.match(/^url\("(.*)"\)$/);
        if (match) track(match[1]);
      }
    }
  }

  const observer = new MutationObserver((mutations) => {
    if (mutations.some(({ type, addedNodes }) =>
      type === "attributes" || Array.from(addedNodes).some((node) =>
        node instanceof Element && (node.matches(artSelector) || node.querySelector(artSelector))
      ))) scan();
  });
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
  signal.addEventListener("abort", () => {
    observer.disconnect();
    status.remove();
    setLoading(false);
  }, { once: true });
  queueMicrotask(scan);
  return { wait };
}
