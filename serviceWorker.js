console.log("Duplicate Warden running");

function normalizeName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/\(\d+\)/g, "")
    .replace(/\.pdf$/i, "")
    .trim();
}

function getBaseName(path) {
  return (path || "").split(/[/\\]/).pop() || "";
}

function preloadDownloadHistory() {
  chrome.downloads.search({}, (items) => {
    const files = items
      .filter(item => item.state === "complete" && item.filename)
      .map(item => ({
        id: item.id,
        name: getBaseName(item.filename),
        size: item.fileSize || 0,
        path: item.filename,
        url: item.finalUrl || item.url || ""
      }));

    chrome.storage.local.set({ files: files }, () => {
      console.log("Preloaded previous downloads:", files.length);
    });
  });
}

preloadDownloadHistory();

chrome.runtime.onStartup.addListener(() => {
  preloadDownloadHistory();
});

chrome.runtime.onInstalled.addListener(() => {
  preloadDownloadHistory();
});

function runDuplicateCheck(downloadItem) {
  if (!downloadItem || !downloadItem.filename) return;

  const filename = getBaseName(downloadItem.filename);
  const fileSize = downloadItem.fileSize || 0;
  const newName = normalizeName(filename);

  console.log("Checking duplicate for:", filename, "size:", fileSize);

  chrome.storage.local.get(["files", "allowNextDownload", "checkedDownloads"], (data) => {
    const files = data.files || [];
    const allowNextDownload = data.allowNextDownload || null;
    const checkedDownloads = data.checkedDownloads || {};

    if (checkedDownloads[downloadItem.id]) return;

    if (
      allowNextDownload &&
      allowNextDownload.name === newName &&
      Date.now() < allowNextDownload.expiresAt
    ) {
      console.log("Allowed duplicate download once");

      checkedDownloads[downloadItem.id] = true;
      chrome.storage.local.set({
        checkedDownloads: checkedDownloads
      }, () => {
        chrome.storage.local.remove("allowNextDownload");
      });

      return;
    }

    const duplicate = files.find(file => {
      const storedName = normalizeName(file.name);

      if (fileSize > 0) {
        return storedName === newName && Number(file.size) === Number(fileSize);
      }

      return storedName === newName;
    });

    if (duplicate) {
      console.log("Duplicate detected — canceling download");

      const notifId = `duplicate-${downloadItem.id}`;

      chrome.storage.local.get(["duplicateActions"], (res) => {
        const duplicateActions = res.duplicateActions || {};

        duplicateActions[notifId] = {
          existingPath: duplicate.path,
          existingId: duplicate.id,
          existingName: duplicate.name,
          redownloadUrl: downloadItem.finalUrl || downloadItem.url || "",
          canceledDownloadId: downloadItem.id,
          duplicateName: newName
        };

        checkedDownloads[downloadItem.id] = true;

        chrome.storage.local.set({
          duplicateActions: duplicateActions,
          checkedDownloads: checkedDownloads
        }, () => {
          chrome.downloads.cancel(downloadItem.id, () => {
            chrome.downloads.erase({ id: downloadItem.id }, () => {
              console.log("Canceled download erased from history");
            });
          });

          chrome.notifications.create(notifId, {
            type: "basic",
            iconUrl: "icon.png",
            title: "Duplicate Warden",
            message: `"${filename}" already exists.`,
            priority: 2,
            buttons: [
              { title: "Open existing file" },
              { title: "Download anyway" }
            ]
          }, () => {
            setTimeout(() => {
              chrome.notifications.clear(notifId);
            }, 5000);
          });
        });
      });
    } else {
      checkedDownloads[downloadItem.id] = true;
      chrome.storage.local.set({ checkedDownloads: checkedDownloads }, () => {
        console.log("No duplicate found");
      });
    }
  });
}

chrome.downloads.onCreated.addListener((download) => {
  console.log("Download created, id:", download.id);

  chrome.downloads.search({ id: download.id }, (res) => {
    const item = res && res[0];
    if (!item) return;

    if (item.filename) {
      runDuplicateCheck(item);
    } else {
      console.log("Filename not ready yet, waiting for onChanged");
    }
  });
});

chrome.downloads.onChanged.addListener((delta) => {
  if (delta.filename && delta.filename.current) {
    chrome.downloads.search({ id: delta.id }, (res) => {
      const item = res && res[0];
      if (!item) return;

      runDuplicateCheck(item);
    });
  }

  if (delta.state?.current !== "complete") return;

  chrome.downloads.search({ id: delta.id }, (res) => {
    const file = res[0];
    if (!file || !file.filename) return;

    chrome.storage.local.get(["files"], (data) => {
      const files = data.files || [];

      const alreadySaved = files.some(f => f.id === file.id);
      if (alreadySaved) return;

      files.push({
        id: file.id,
        name: getBaseName(file.filename),
        size: file.fileSize || 0,
        path: file.filename,
        url: file.finalUrl || file.url || ""
      });

      chrome.storage.local.set({ files: files }, () => {
        console.log("File saved to history");
      });
    });
  });
});

chrome.notifications.onButtonClicked.addListener((notifId, btnIndex) => {
  chrome.storage.local.get(["duplicateActions"], (res) => {
    const duplicateActions = res.duplicateActions || {};
    const info = duplicateActions[notifId];

    if (!info) return;

    if (btnIndex === 0) {
      if (info.existingId != null) {
        chrome.downloads.open(info.existingId, () => {
          if (chrome.runtime.lastError) {
            console.log("Could not open existing file:", chrome.runtime.lastError.message);
          }
        });
      }
    }

    if (btnIndex === 1) {
      console.log("User wants to download anyway");

      chrome.storage.local.set({
        allowNextDownload: {
          name: info.duplicateName,
          expiresAt: Date.now() + 30000
        }
      }, () => {
        if (info.redownloadUrl) {
          chrome.downloads.download({
            url: info.redownloadUrl,
            saveAs: true
          });
        }
      });
    }

    chrome.notifications.clear(notifId);

    delete duplicateActions[notifId];
    chrome.storage.local.set({ duplicateActions: duplicateActions });
  });
});