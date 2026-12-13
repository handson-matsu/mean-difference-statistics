"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const fmt = Charts.format;
  const { blue, teal, purple, red, bars } = Charts.colors;
  const counts = new Intl.NumberFormat("ja");
  const number = value => counts.format(value);
  const percent = value => `${fmt(100 * value, 2)}%`;
  const pLabel = value => value === 0 ? "1e−300 未満" : fmt(value, 5);
  const levels = [0.01, 0.05, 0.10];
  const choices = [1, 10, 100, 1000];
  const degrees = [1, 2, 3, 5, 10, 20, 30, 50, 100];
  const initial = { meanA: 50, meanB: 50, varianceA: 100, varianceB: 100, nA: 12, nB: 16, rho: .8, alpha: .05 };
  const makeTest = () => ({ view: "quiz", config: { ...initial }, quizAlpha: .05, quiz: null, truthDeck: [], history: null });
  const models = {
    generate: { df: 5, history: Charts.history(6), latest: null },
    independent: makeTest(),
    paired: makeTest()
  };
  let mode = "generate";
  const paired = () => mode === "paired";

  const card = (heading, content, style = "") => `<section class="card ${style}"><h3>${heading}</h3>${content}</section>`;
  const disclosure = (id, title, content, open = false) =>
    `<details class="card disclosure" data-detail="${id}" ${open ? "open" : ""}><summary>${title}</summary>${content}</details>`;
  const statGrid = items => `<dl class="stat-grid">${items.map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
  const legend = items => `<div class="legend">${items.map(([label, color, style = "solid"]) =>
    `<span style="--key:${color};--key-style:${style}">${label}</span>`).join("")}</div>`;
  const table = (label, headers, rows) => `<div class="table-scroll" tabindex="0" role="region" aria-label="${label}">
    <table aria-label="${label}"><thead><tr>${headers.map(title => `<th scope="col">${title}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([id, ...values]) => `<tr><th scope="row">${id}</th>${values.map(value =>
      `<td>${value === undefined ? "—" : fmt(value)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const button = (label, attr, primary = false) => `<button type="button" class="action${primary ? " primary" : ""}" ${attr}>${label}</button>`;
  const runButtons = label => `<div><div class="control-label">${label}</div><div class="actions">
    ${choices.map(count => button(`${number(count)}回`, `data-run="${count}"`, count === 1)).join("")}
    ${button("リセット", "data-reset")}</div></div>`;
  const numeric = (name, label, value, min, max, step = "any") =>
    `<label class="field">${label}<input type="number" name="${name}" value="${value}" min="${min}" max="${max}" step="${step}" required></label>`;
  const alphaField = (name, value) => `<label class="field">有意水準<select name="${name}">${levels.map(alpha =>
    `<option value="${alpha}" ${alpha === value ? "selected" : ""}>${percent(alpha)}</option>`).join("")}</select></label>`;
  const layout = (left, right) => `<div class="results-grid"><div class="stack">${left}</div><div class="stack">${right}</div></div>`;
  const offscreen = data => `<p class="note">表示範囲外 ${number(data.below + data.above)} 件（左 ${number(data.below)}・右 ${number(data.above)}）</p>`;
  const normalRef = Charts.normalCurve(0, 1, blue);
  const tRef = df => ({ center: 0, fn: x => Statistics.tDensity(x, df), color: blue });

  function testReference(config) {
    const df = paired() ? config.nA - 1 : null;
    const p = df === null ? Statistics.normalP : x => Statistics.tP(x, df);
    const cutoff = Statistics.critical(config.alpha, p);
    return { p, cutoff, curve: df === null ? normalRef : tRef(df), df,
      name: df === null ? "標準正規分布" : `t分布（自由度 ${df}）`,
      symbol: df === null ? "Z" : "T", limit: Math.max(6, Math.ceil(cutoff * 1.24)) };
  }

  function structure() {
    if (paired()) {
      return `<div class="structure" role="img" aria-label="同じ対象者の測定前Aと測定後Bを結び、対象者ごとに差を求める">
        <span class="group a">測定前 A₁　A₂　A₃</span>
        <span class="connect" aria-hidden="true">↕　 ↕　 ↕</span>
        <span class="group b">測定後 B₁　B₂　B₃</span>
      </div>`;
    }
    return `<div class="structure separate" role="img" aria-label="対応関係のないAの3人とBの4人の標本">
      <span class="group a">集団 A　● ● ●</span>
      <span class="group b">集団 B　● ● ● ●</span>
    </div>`;
  }

  function experimentFields(config) {
    return `<div class="condition-fields">
      ${numeric("meanA", "A の母平均", config.meanA, -1e6, 1e6)}
      ${numeric("meanB", "B の母平均", config.meanB, -1e6, 1e6)}
      ${numeric("varianceA", "A の母分散", config.varianceA, .000001, 1e6)}
      ${numeric("varianceB", "B の母分散", config.varianceB, .000001, 1e6)}
      ${paired() ? numeric("rho", "母相関 ρ", config.rho, -.95, .95) : ""}
      ${paired() ? numeric("nA", "組数 n", config.nA, 2, 500, 1) : numeric("nA", "標本サイズ nA", config.nA, 1, 500, 1) + numeric("nB", "標本サイズ nB", config.nB, 1, 500, 1)}
      ${alphaField("alpha", config.alpha)}
    </div>`;
  }

  function renderPage() {
    document.querySelectorAll("[data-mode]").forEach(tab =>
      tab.setAttribute("aria-pressed", String(tab.dataset.mode === mode)));
    const model = models[mode];
    if (mode === "generate") {
      $("#lesson").innerHTML = `<div class="lesson-heading intro">
        <div><h2>標準正規乱数から t 分布を作る</h2><p>分子の Z と独立な k 個の標準正規乱数を使い、T = Z / √(U/k) を作ります。自由度を変えて裾の厚さを比べましょう。</p></div>
      </div>
      <form class="card settings" id="settings">
        <div class="toolbar">
          ${numeric("df", "自由度 k（1～100）", model.df, 1, 100, 1)}
          <div><div class="control-label">自由度を選ぶ</div><div class="actions presets">${degrees.map(df =>
            button(df, `data-df="${df}" aria-pressed="${df === model.df}"`)).join("")}</div></div>
          ${runButtons("標準正規乱数から生成")}
        </div><p id="config-error" role="alert" hidden></p>
      </form><div id="display"></div>`;
    } else {
      const title = paired() ? "同じ対象者の前後を比べる" : "独立な2つの集団を比べる";
      const description = paired()
        ? "対象者ごとに B − A を求め、その差を1つの標本として扱います。標本サイズは対応のある組の個数です。"
        : "別々の集団から独立に標本を抽出し、2つの標本平均の差 B − A を求めます。標本サイズは集団ごとに設定できます。";
      $("#lesson").innerHTML = `<div class="lesson-heading intro"><div><h2>${title}</h2><p>${description}</p></div>${structure()}</div>
      <form class="card settings" id="settings">
        <div class="actions switch" aria-label="学習方法">
          ${button("1回の検定（クイズ）", `data-view="quiz" aria-pressed="${model.view === "quiz"}"`)}
          ${button("繰り返し検定（実験）", `data-view="experiment" aria-pressed="${model.view === "experiment"}"`)}
        </div>
        ${model.view === "quiz"
          ? `<div class="toolbar">${alphaField("quizAlpha", model.quizAlpha)}<div class="actions">${button(model.quiz ? "次の標本を抽出" : "標本を抽出", "data-draw", true)}</div></div>`
          : `<div class="toolbar experiment-toolbar">${experimentFields(model.config)}${runButtons("新しい標本で実験")}</div>`}
        <p id="config-error" role="alert" hidden></p>
      </form><div id="display"></div>`;
    }
    renderResults();
  }

  function generationResults(model) {
    const { df, history, latest } = model;
    const detail = latest ? statGrid([["分子 Z", fmt(latest.z)], ["カイ二乗統計量 U", fmt(latest.u)],
      ["U/k", fmt(latest.u / df)], ["T", fmt(latest.statistic)]])
      + `<p class="formula">T = Z / √(U/k) = ${fmt(latest.z)} / √(${fmt(latest.u)} / ${df}) = <strong>${fmt(latest.statistic)}</strong></p>`
      + (latest.statistic === null ? '<p class="warning">分母が0などのため、この試行の T は計算できません。</p>' : "")
      + table("分母を構成する乱数", ["i", "Zᵢ", "Zᵢ²"], latest.values.map((z, i) => [i + 1, z, z ** 2]))
      : '<p class="empty">生成回数を選ぶと、分子の標準正規乱数と分母を作る乱数が表示されます。</p>';
    const chart = Charts.density({ min: history.min, max: history.max, curves: [tRef(df), { ...normalRef, color: teal, dash: true }],
      histogram: history, latest: history.latest, xLabel: "T", label: `生成した T のヒストグラムと自由度 ${df} の t 分布、標準正規分布` });
    return layout(card("直近の生成と計算", detail),
      card("生成した T の分布", statGrid([["累積生成回数", number(history.total)], ["無効", number(history.invalid)]])
        + chart + legend([["生成した T", bars], [`t分布（自由度 ${df}）`, blue], ["標準正規分布", teal, "dashed"],
          ...(history.latest === null ? [] : [[`直近の T = ${fmt(history.latest)}${Math.abs(history.latest) > history.max ? "（範囲外・端に表示）" : ""}`, purple]])])
        + offscreen(history), "chart-card"));
  }

  function sampleCard(trial) {
    if (!trial) return card("標本と計算", '<p class="empty">標本を抽出すると、ここに標本データと計算過程が表示されます。</p>');
    const { a, b, differences, averageA, averageB, difference, squares, variance, sd, se, statistic } = trial;
    const sizes = paired() ? [["組数 n", a.length], ["自由度", a.length - 1]]
      : [["標本サイズ nA", a.length], ["標本サイズ nB", b.length], ["標本平均 X̄", fmt(averageA)], ["標本平均 Ȳ", fmt(averageB)]];
    const metrics = paired() ? [["差の平均 D̄", fmt(difference)], ["不偏分散 sD²", fmt(variance)], ["標本標準偏差 sD", fmt(sd)]]
      : [["標本平均の差 B − A", fmt(difference)]];
    const formula = paired()
      ? `<p>sD² = Σ(Dᵢ − D̄)² / (n − 1) = ${fmt(squares)} / ${a.length - 1} = ${fmt(variance)}<br>
         SE = sD / √n = ${fmt(sd)} / √${a.length} = ${fmt(se)}<br>
         T = D̄ / SE = ${fmt(difference)} / ${fmt(se)} = <strong>${fmt(statistic)}</strong></p>`
      : `<p>Ȳ − X̄ = ${fmt(averageB)} − (${fmt(averageA)}) = ${fmt(difference)}<br>
         SE = √(σA²/nA + σB²/nB) = √(${fmt(trial.config.varianceA)}/${a.length} + ${fmt(trial.config.varianceB)}/${b.length}) = ${fmt(se)}<br>
         Z = (Ȳ − X̄) / SE = ${fmt(difference)} / ${fmt(se)} = <strong>${fmt(statistic)}</strong></p>`;
    const sample = paired()
      ? table("対応のある標本", ["対象者", "測定前 A", "測定後 B", "差 D = B − A"], a.map((value, i) => [i + 1, value, b[i], differences[i]]))
      : table("独立な標本 A と B", ["標本内の番号", "集団 A", "集団 B"],
        Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [i + 1, a[i], b[i]]));
    return card("直近の標本と計算", statGrid([...sizes, ...metrics, ["標準誤差 SE", fmt(se)], [paired() ? "検定統計量 T" : "検定統計量 Z", fmt(statistic)]])
      + `<div class="formula">${formula}</div>`
      + (statistic === null ? '<p class="warning">標準誤差が0などのため、検定統計量を計算できません。この試行は無効です。</p>' : "")
      + sample);
  }

  function populationCard(config, open = false) {
    const stats = [["A の母平均", fmt(config.meanA)], ["B の母平均", fmt(config.meanB)],
      ["A の母分散", fmt(config.varianceA)], ["B の母分散", fmt(config.varianceB)],
      ["母平均の差 μB − μA", fmt(config.meanB - config.meanA)]];
    if (!paired()) {
      const chart = Charts.population([Charts.normalCurve(config.meanA, config.varianceA, teal),
        { ...Charts.normalCurve(config.meanB, config.varianceB, blue), dash: true }], "測定値", "母集団 A と B の確率密度");
      return disclosure("population", "母集団 A・B の設定と確率密度", statGrid(stats) + chart
        + legend([["母集団 A", teal], ["母集団 B", blue, "dashed"]]), open);
    }
    const difference = Statistics.differencePopulation(config);
    return disclosure("population", "母集団の設定と差の確率密度", statGrid([...stats, ["母相関 ρ", fmt(config.rho)], ["差の母分散", fmt(difference.variance)]])
      + `<p class="formula">Var(Y − X) = σA² + σB² − 2ρσAσB<br>
         = ${fmt(config.varianceA)} + ${fmt(config.varianceB)} − 2 × (${fmt(config.rho)}) × √${fmt(config.varianceA)} × √${fmt(config.varianceB)}
         = <strong>${fmt(difference.variance)}</strong></p>`
      + Charts.population([Charts.normalCurve(difference.mean, difference.variance, teal)], "母集団の差 D（B − A）", "母集団の差の確率密度")
      + '<p class="note">母分散を固定して相関を強めると、差の母分散は小さくなります。t検定の標準誤差には、標本の差から求めた不偏分散を使います。</p>', open);
  }

  function pairedSamplePlots(trial) {
    return trial && paired() ? card("対応関係と差の分布", `<div class="paired-plots">
      <div><h4>標本の散布図</h4>${Charts.pairedPlot(trial.a, trial.b, false)}</div>
      <div><h4>対象者ごとの前後</h4>${Charts.pairedPlot(trial.a, trial.b, true)}</div>
      </div><h4>標本の差 D</h4>${Charts.differences(trial.differences)}`) : "";
  }

  function rejectionChart(reference, alpha, trial, history, showHistogram) {
    const { symbol, name, curve, cutoff, limit } = reference;
    const statistic = trial?.statistic ?? null;
    const chart = Charts.density({ min: -limit, max: limit, curves: [curve],
      histogram: showHistogram ? history : null, latest: statistic, cutoff, xLabel: `検定統計量 ${symbol}`,
      label: `帰無仮説の下の${name}、左右の棄却域${statistic === null ? "" : "、直近の検定統計量"}` });
    const keys = [[`帰無仮説の下の${name}`, blue], [`棄却域（片側 ${percent(alpha / 2)}）`, red]];
    if (showHistogram) keys.unshift(["実験で得た統計量", bars]);
    if (statistic !== null) keys.push([`${symbol} = ${fmt(statistic)}${Math.abs(statistic) > limit ? "（範囲外・端に表示）" : ""}`, purple]);
    return chart + legend(keys) + (showHistogram ? offscreen(history) : "");
  }

  function quizFeedback(quiz, reference) {
    const { trial, answer } = quiz;
    const rejected = Math.abs(trial.statistic) >= reference.cutoff;
    const trueNull = quiz.config.meanB === quiz.config.meanA;
    const decision = rejected ? "棄却する" : "棄却しない";
    const outcome = trueNull
      ? (rejected ? "第一種の過誤（真の帰無仮説を棄却）" : "真の帰無仮説を棄却しなかった")
      : (rejected ? "偽の帰無仮説を棄却した" : "第二種の過誤（偽の帰無仮説を棄却しなかった）");
    return `<div class="feedback" id="answer-feedback" tabindex="-1" role="status">
      <p><strong>${answer === rejected ? "正解" : "不正解"}</strong>　正しい判断は「帰無仮説を${decision}」です。<br>
      |${reference.symbol}| = ${fmt(Math.abs(trial.statistic), 5)} は棄却域${rejected ? "に入ります" : "の外にあります"}。</p>
      <p><strong>両側 p 値 ${pLabel(reference.p(trial.statistic))}</strong></p>
      <p><strong>母集団での真偽と検定結果</strong><br>母平均の差 ${fmt(quiz.config.meanB - quiz.config.meanA)}（${trueNull ? "差なし" : "差あり"}） · ${outcome}</p>
      <p>棄却しない場合は、差があると判断するための証拠が有意水準に照らして十分に得られなかったことを表します。母平均が等しいと証明されたわけではありません。</p></div>`;
  }

  function hypotheses() {
    return paired() ? "H₀：μD = 0　　H₁：μD ≠ 0" : "H₀：μB − μA = 0　　H₁：μB − μA ≠ 0";
  }

  function quizResults(model) {
    const quiz = model.quiz;
    const trial = quiz?.trial;
    const reference = testReference(quiz?.config ?? { ...initial, alpha: model.quizAlpha });
    const revealed = quiz && quiz.answer !== null;
    const known = trial && !paired() ? `<p class="note">検定で既知の母分散　σA² = ${fmt(quiz.config.varianceA)}、σB² = ${fmt(quiz.config.varianceB)}</p>` : "";
    let prompt = '<p class="note">標本を抽出し、検定統計量が棄却域に入るか確かめましょう。</p>';
    if (revealed) prompt = quizFeedback(quiz, reference);
    else if (trial?.statistic === null) prompt = '<p class="warning">無効な試行です。次の標本を抽出してください。</p>';
    else if (trial) prompt = `<div class="actions decision">
      ${button("帰無仮説を棄却する", 'data-answer="reject"', true)}
      ${button("帰無仮説を棄却しない", 'data-answer="retain"')}</div>`;
    return layout(sampleCard(trial) + pairedSamplePlots(trial),
      card("両側検定の棄却域", `<p class="hypotheses">${hypotheses()}</p>` + known
        + (quiz || !paired() ? rejectionChart(reference, model.quizAlpha, trial, null, false) : "")
        + prompt, "chart-card")
      + (revealed ? populationCard(quiz.config, true) : ""));
  }

  function experimentResults(model) {
    const { config } = model;
    const reference = testReference(config);
    const history = model.history ?? Charts.history(reference.limit);
    const valid = history.total - history.invalid;
    const retained = valid - history.rejected;
    const trueNull = config.meanB === config.meanA;
    const rate = count => valid ? percent(count / valid) : "—";
    const rates = [["棄却率", rate(history.rejected)],
      [trueNull ? "第一種の過誤の割合" : "検出力（実験値）", rate(history.rejected)]];
    if (!trueNull) rates.push(["第二種の過誤の割合", rate(retained)]);
    const summary = statGrid([["累積実験回数", number(history.total)], ["棄却", number(history.rejected)],
      ["棄却しない", number(retained)], ["無効", number(history.invalid)]]);
    return layout(sampleCard(model.latest) + populationCard(config, true) + pairedSamplePlots(model.latest),
      card("検定統計量のヒストグラム", `<p class="hypotheses">${hypotheses()}</p>` + summary
        + `<div class="rates">${statGrid(rates)}</div>`
        + rejectionChart(reference, config.alpha, model.latest, history, true)
        + `<p class="note">この設定では帰無仮説が${trueNull ? "真" : "偽"}です。検定の基準には常に帰無仮説の下の${reference.name}を使います。割合は有効な試行 ${number(valid)} 件を分母に計算します。</p>`, "chart-card"));
  }

  function renderResults() {
    const display = $("#display");
    const details = new Map(Array.from(display.querySelectorAll("details"), node => [node.dataset.detail, node.open]));
    const model = models[mode];
    display.innerHTML = mode === "generate" ? generationResults(model)
      : model.view === "quiz" ? quizResults(model) : experimentResults(model);
    display.querySelectorAll("details").forEach(node => {
      if (details.has(node.dataset.detail)) node.open = details.get(node.dataset.detail);
    });
  }

  function clearExperiment(model) {
    model.history = null;
    model.latest = null;
  }

  function updateConfig() {
    const model = models[mode];
    const form = $("#settings");
    const invalid = Array.from(form.elements).find(element => element.willValidate && !element.validity.valid);
    const error = $("#config-error");
    error.hidden = !invalid;
    error.textContent = invalid ? `${invalid.labels[0].textContent.trim()}の入力値を確認してください。` : "";
    if (invalid) return false;
    const data = new FormData(form);
    if (mode === "generate") {
      const df = Number(data.get("df"));
      if (df !== model.df) {
        Object.assign(model, { df, history: Charts.history(6), latest: null });
        document.querySelectorAll("[data-df]").forEach(node =>
          node.setAttribute("aria-pressed", String(Number(node.dataset.df) === df)));
        renderResults();
      }
    } else if (model.view === "quiz") {
      const alpha = Number(data.get("quizAlpha"));
      if (alpha !== model.quizAlpha) {
        model.quizAlpha = alpha;
        model.quiz = null;
        $("[data-draw]").textContent = "標本を抽出";
        renderResults();
      }
    } else {
      const config = { ...model.config };
      for (const [name, value] of data) config[name] = Number(value);
      if (Object.keys(config).some(name => config[name] !== model.config[name])) {
        model.config = config;
        clearExperiment(model);
        renderResults();
      }
    }
    return true;
  }

  function drawQuiz(model) {
    const pick = values => values[Math.floor(Math.random() * values.length)];
    if (!model.truthDeck.length) {
      const deck = [false, false, false, true, true, true];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      model.truthDeck = deck;
    }
    const meanA = pick([45, 50, 55]);
    const shift = model.truthDeck.pop() ? pick([-8, -5, -3, 3, 5, 8]) : 0;
    const config = { meanA, meanB: meanA + shift, varianceA: pick([64, 100, 144]),
      varianceB: pick([64, 100, 144]), nA: pick([8, 10, 12, 16]), nB: pick([9, 11, 13, 17]),
      rho: pick([.4, .6, .8]), alpha: model.quizAlpha };
    model.quiz = { config, trial: { ...Statistics.trial(config, paired()), config }, answer: null };
    $("[data-draw]").textContent = "次の標本を抽出";
  }

  function run(model, count) {
    if (mode === "generate") {
      for (let i = 0; i < count; i++) {
        model.latest = Statistics.generateT(model.df);
        Charts.record(model.history, model.latest.statistic);
      }
    } else {
      const config = model.config;
      const { cutoff, limit } = testReference(config);
      model.history ??= Charts.history(limit);
      for (let i = 0; i < count; i++) {
        const trial = Statistics.trial(config, paired());
        Charts.record(model.history, trial.statistic, cutoff);
        if (i === count - 1) model.latest = { ...trial, config };
      }
    }
  }

  document.addEventListener("change", event => {
    if (event.target.form?.id === "settings") updateConfig();
  });

  document.addEventListener("submit", event => {
    if (event.target.id === "settings") {
      event.preventDefault();
      updateConfig();
    }
  });

  document.addEventListener("click", event => {
    const control = event.target.closest("button");
    if (!control) return;
    const { dataset } = control;
    const model = models[mode];
    if (dataset.mode && mode !== dataset.mode) {
      mode = dataset.mode;
      renderPage();
      return;
    }
    if (dataset.view && model.view !== dataset.view) {
      model.view = dataset.view;
      renderPage();
      $(`[data-view="${dataset.view}"]`).focus();
      return;
    }
    if (dataset.df) {
      $('[name="df"]').value = dataset.df;
      updateConfig();
    } else if (dataset.run) {
      if (!updateConfig()) return;
      run(model, Number(dataset.run));
      renderResults();
    } else if ("reset" in dataset) {
      if (mode === "generate") Object.assign(model, { history: Charts.history(6), latest: null });
      else clearExperiment(model);
      renderResults();
    } else if ("draw" in dataset) {
      drawQuiz(model);
      renderResults();
    } else if (dataset.answer && model.quiz?.answer === null && model.quiz.trial.statistic !== null) {
      model.quiz.answer = dataset.answer === "reject";
      renderResults();
      $("#answer-feedback").focus();
    }
  });

  renderPage();

  // The deferred script runs once per document, including after a reload.
  try {
    const accessUrl = new URL("https://script.google.com/macros/s/AKfycbxssCIHsD-N97SHxNC_GN0ihYeC0qy-lb-EY0KmSs6Gnztaph1sITMerLVEnNWOGkYc/exec");
    accessUrl.searchParams.set("app", "mean-difference-statistics");
    fetch(accessUrl.href, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      keepalive: true
    }).catch(() => {});
  } catch {
    // Access recording is independent of the classroom activity.
  }
})();
