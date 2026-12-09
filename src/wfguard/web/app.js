(() => {
  "use strict";

  const state = {
    mode: "path",
    activeView: "findings",
    severityFilter: "all",
    lastScan: null,
    rulesLoaded: false,
  };

  const els = {
    workspaceBadge: document.getElementById("workspace-badge"),
    modePathTab: document.getElementById("mode-path-tab"),
    modePasteTab: document.getElementById("mode-paste-tab"),
    pathGroup: document.getElementById("path-input-group"),
    pasteGroup: document.getElementById("paste-input-group"),
    scanForm: document.getElementById("scan-form"),
    inputPath: document.getElementById("input-path"),
    inputYaml: document.getElementById("input-yaml"),
    inputFailOn: document.getElementById("input-fail-on"),
    inputIgnore: document.getElementById("input-ignore"),
    btnRunScan: document.getElementById("btn-run-scan"),
    btnLoadRules: document.getElementById("btn-load-rules"),
    btnCopyCmd: document.getElementById("btn-copy-cmd"),
    btnDownloadJson: document.getElementById("btn-download-json"),
    btnDownloadSarif: document.getElementById("btn-download-sarif"),
    executedCommand: document.getElementById("executed-command"),
    statusBadge: document.getElementById("status-badge"),
    errorBanner: document.getElementById("error-banner"),
    kpiFiles: document.getElementById("kpi-files"),
    kpiTotal: document.getElementById("kpi-total"),
    kpiCritHigh: document.getElementById("kpi-crit-high"),
    kpiSuppressed: document.getElementById("kpi-suppressed"),
    kpiExit: document.getElementById("kpi-exit"),
    findingsEmpty: document.getElementById("findings-empty"),
    findingsTable: document.getElementById("findings-table"),
    findingsTbody: document.getElementById("findings-tbody"),
    terminalPre: document.getElementById("terminal-pre"),
    jsonPre: document.getElementById("json-pre"),
    sarifPre: document.getElementById("sarif-pre"),
    rulesTbody: document.getElementById("rules-tbody"),
  };

  function setStatus(label, kind) {
    els.statusBadge.textContent = label;
    els.statusBadge.className = "status-badge status-" + kind;
  }

  function showError(message) {
    if (!message) {
      els.errorBanner.classList.add("hidden");
      els.errorBanner.textContent = "";
      return;
    }
    els.errorBanner.textContent = message;
    els.errorBanner.classList.remove("hidden");
  }

  function setMode(mode) {
    state.mode = mode;
    const isPath = mode === "path";
    els.modePathTab.classList.toggle("active", isPath);
    els.modePasteTab.classList.toggle("active", !isPath);
    els.modePathTab.setAttribute("aria-selected", String(isPath));
    els.modePasteTab.setAttribute("aria-selected", String(!isPath));
    els.pathGroup.classList.toggle("hidden", !isPath);
    els.pasteGroup.classList.toggle("hidden", isPath);
  }

  function setView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".view-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.view === viewName);
    });
    ["findings", "terminal", "json", "sarif", "rules"].forEach((name) => {
      const node = document.getElementById("view-" + name);
      if (node) {
        node.classList.toggle("hidden", name !== viewName);
      }
    });
    if (viewName === "rules" && !state.rulesLoaded) {
      loadRules();
    }
  }

  function setControlsDisabled(disabled) {
    els.btnRunScan.disabled = disabled;
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.disabled = disabled;
    });
    els.btnLoadRules.disabled = disabled;
  }

  function createTextEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    return el;
  }

  function renderFindings() {
    const report = state.lastScan ? state.lastScan.report : null;
    const allFindings = report && Array.isArray(report.findings) ? report.findings : [];
    const filtered = state.severityFilter === "all"
      ? allFindings
      : allFindings.filter((f) => f.severity === state.severityFilter);

    els.findingsTbody.textContent = "";

    if (!state.lastScan) {
      els.findingsEmpty.textContent = "Tarama baslatmak icin yukaridaki butonlardan birini secin.";
      els.findingsEmpty.classList.remove("hidden");
      els.findingsTable.classList.add("hidden");
      return;
    }

    if (filtered.length === 0) {
      els.findingsEmpty.textContent = allFindings.length === 0
        ? "Tarama tamamlandi: guvenlik bulgusu tespit edilmedi."
        : "Secilen seviye filtresine uyan bulgu yok.";
      els.findingsEmpty.classList.remove("hidden");
      els.findingsTable.classList.add("hidden");
      return;
    }

    els.findingsEmpty.classList.add("hidden");
    els.findingsTable.classList.remove("hidden");

    for (const f of filtered) {
      const tr = document.createElement("tr");

      const tdSev = document.createElement("td");
      tdSev.appendChild(createTextEl("span", "sev-pill sev-" + f.severity, f.severity));

      const tdRule = document.createElement("td");
      tdRule.className = "mono-cell";
      tdRule.appendChild(createTextEl("strong", "", f.rule_id));
      tdRule.appendChild(createTextEl("span", "sub-meta", f.cwe));

      const tdLoc = document.createElement("td");
      tdLoc.className = "mono-cell";
      tdLoc.textContent = f.file_path;
      tdLoc.appendChild(createTextEl("span", "sub-meta", "Satir " + f.line + ":" + f.column));

      const tdDetail = document.createElement("td");
      tdDetail.appendChild(createTextEl("div", "finding-msg", f.message));
      if (f.snippet) {
        tdDetail.appendChild(createTextEl("div", "finding-snippet", f.snippet));
      }
      tdDetail.appendChild(createTextEl("div", "finding-fix", "Cozum: " + f.remediation));

      tr.append(tdSev, tdRule, tdLoc, tdDetail);
      els.findingsTbody.appendChild(tr);
    }
  }

  function renderScanResult(data) {
    state.lastScan = data;
    const summary = data.report.summary;
    const bySev = summary.by_severity || {};
    const critHigh = (bySev.critical || 0) + (bySev.high || 0);

    els.executedCommand.textContent = data.command;
    els.kpiFiles.textContent = String(summary.files_scanned);
    els.kpiTotal.textContent = String(summary.total_findings);
    els.kpiCritHigh.textContent = String(critHigh);
    els.kpiSuppressed.textContent = String(summary.suppressed);
    els.kpiExit.textContent = String(data.exit_code);

    if (data.exit_code === 0) {
      setStatus("Temiz (Exit 0)", "ok");
    } else if (data.exit_code === 1) {
      setStatus("Bulgu Var (Exit 1)", "warn");
    } else {
      setStatus("Hata (Exit " + data.exit_code + ")", "err");
    }

    const errors = data.report.errors || [];
    if (errors.length > 0) {
      showError(errors.map((e) => e.file_path + ": " + e.error).join(" | "));
    } else {
      showError("");
    }

    els.terminalPre.textContent = data.terminal_output || "Cikti yok.";
    els.jsonPre.textContent = JSON.stringify(data.report, null, 2);
    els.sarifPre.textContent = data.sarif_output || "SARIF uretilemedi.";

    els.btnDownloadJson.disabled = false;
    els.btnDownloadSarif.disabled = !data.sarif_output;
    renderFindings();
  }

  async function runScan(overridePath) {
    const payload = {
      fail_on: els.inputFailOn.value,
      ignore: els.inputIgnore.value.trim(),
    };

    if (typeof overridePath === "string") {
      setMode("path");
      els.inputPath.value = overridePath;
      payload.path = overridePath;
    } else if (state.mode === "paste") {
      const yamlText = els.inputYaml.value;
      if (!yamlText.trim()) {
        showError("Lutfen taranacak YAML icerigini yapistirin.");
        return;
      }
      payload.yaml_content = yamlText;
    } else {
      payload.path = els.inputPath.value.trim() || ".";
    }

    showError("");
    setControlsDisabled(true);
    setStatus("Calisiyor...", "running");

    try {
      const resp = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (data.command) {
        els.executedCommand.textContent = data.command;
      }
      if (!resp.ok) {
        setStatus("Hata (Exit " + (data.exit_code ?? resp.status) + ")", "err");
        showError(data.error || "Tarama sirasinda hata olustu.");
        return;
      }
      renderScanResult(data);
    } catch (err) {
      setStatus("Baglanti Hatasi", "err");
      showError("Sunucuya ulasilamadi: " + err.message);
    } finally {
      setControlsDisabled(false);
    }
  }

  async function loadRules() {
    setControlsDisabled(true);
    setStatus("Kurallar Yukleniyor...", "running");
    try {
      const resp = await fetch("/api/rules");
      const data = await resp.json();
      els.executedCommand.textContent = data.command || "wfguard rules";
      els.rulesTbody.textContent = "";
      for (const r of data.rules || []) {
        const tr = document.createElement("tr");
        const tdId = createTextEl("td", "mono-cell", r.rule_id);
        const tdSev = document.createElement("td");
        tdSev.appendChild(createTextEl("span", "sev-pill sev-" + r.severity, r.severity));
        const tdCwe = createTextEl("td", "mono-cell", r.cwe);
        const tdDesc = document.createElement("td");
        tdDesc.appendChild(createTextEl("div", "finding-msg", r.title));
        tdDesc.appendChild(createTextEl("div", "finding-fix", r.description + " Cozum: " + r.remediation));
        tr.append(tdId, tdSev, tdCwe, tdDesc);
        els.rulesTbody.appendChild(tr);
      }
      if (data.terminal_output) {
        els.terminalPre.textContent = data.terminal_output;
      }
      state.rulesLoaded = true;
      setStatus("Hazir (Exit " + data.exit_code + ")", "ok");
    } catch (err) {
      setStatus("Hata", "err");
      showError("Kurallar yuklenemedi: " + err.message);
    } finally {
      setControlsDisabled(false);
    }
  }

  function downloadText(filename, text, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function initHealth() {
    try {
      const resp = await fetch("/api/health");
      const data = await resp.json();
      els.workspaceBadge.textContent = "Workspace: " + data.workspace;
    } catch {
      els.workspaceBadge.textContent = "Workspace: baglanti yok";
    }
  }

  els.modePathTab.addEventListener("click", () => setMode("path"));
  els.modePasteTab.addEventListener("click", () => setMode("paste"));

  document.querySelectorAll(".view-tab").forEach((tab) => {
    tab.addEventListener("click", () => setView(tab.dataset.view));
  });

  document.querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.severityFilter = pill.dataset.severity;
      document.querySelectorAll(".filter-pill").forEach((p) => {
        p.classList.toggle("active", p === pill);
      });
      renderFindings();
    });
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setView("findings");
      runScan(btn.dataset.preset);
    });
  });

  els.btnLoadRules.addEventListener("click", () => {
    setView("rules");
    loadRules();
  });

  els.scanForm.addEventListener("submit", (event) => {
    event.preventDefault();
    runScan();
  });

  els.btnCopyCmd.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.executedCommand.textContent);
      els.btnCopyCmd.textContent = "Kopyalandi";
      setTimeout(() => {
        els.btnCopyCmd.textContent = "Komutu Kopyala";
      }, 1500);
    } catch {
      showError("Pano erisimi tarayici tarafindan engellendi.");
    }
  });

  els.btnDownloadJson.addEventListener("click", () => {
    if (!state.lastScan) return;
    downloadText(
      "wfguard-report.json",
      JSON.stringify(state.lastScan.report, null, 2),
      "application/json",
    );
  });

  els.btnDownloadSarif.addEventListener("click", () => {
    if (!state.lastScan || !state.lastScan.sarif_output) return;
    downloadText(
      "wfguard-results.sarif",
      state.lastScan.sarif_output,
      "application/sarif+json",
    );
  });

  initHealth();
})();
