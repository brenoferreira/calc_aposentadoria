(function () {
  "use strict";

  /* ── Formatadores ── */
  function fmtBRL(v) {
    return "R$ " + Math.round(v).toLocaleString("pt-BR");
  }

  function fmtBRLCompact(v) {
    var abs = Math.abs(v);
    var sign = v < 0 ? "-" : "";
    if (abs >= 1e9) return sign + "R$ " + (abs / 1e9).toFixed(2).replace(".", ",") + " bi";
    if (abs >= 1e6) return sign + "R$ " + (abs / 1e6).toFixed(2).replace(".", ",") + " M";
    if (abs >= 1e3) return sign + "R$ " + (abs / 1e3).toFixed(0) + " K";
    return sign + fmtBRL(abs);
  }

  function fmtPct(v, decimals) {
    return v.toFixed(decimals === undefined ? 2 : decimals).replace(".", ",") + "%";
  }

  /* ── Helpers de DOM ── */
  function $id(id) { return document.getElementById(id); }
  function num(id) {
    var val = $id(id).value;
    if (id === "custo" || id === "patrimonio" || id === "aporte") {
      val = val.replace(/\./g, "");
    }
    return parseFloat(val) || 0;
  }
  function int(id) { return parseInt($id(id).value, 10) || 0; }

  /* ── Cálculo principal ── */
  function calcular() {
    var inflacaoAa   = num("inflacao")  / 100;
    var custoAtual   = num("custo");
    var patAtual     = num("patrimonio");
    var aporteMensal = num("aporte");
    var rendAnualPct = num("rendimento") / 100;
    var idade        = int("idade");
    var idadeApos    = int("idadeApos");
    var taxaRetirada = num("retirada")  / 100;

    /* Validação básica */
    if (idadeApos <= idade) {
      setVerdictError("A idade de aposentadoria deve ser maior que a idade atual.");
      return null;
    }

    var anos  = idadeApos - idade;
    var meses = anos * 12;

    /* 1. Custo de vida futuro (juros compostos anuais) */
    var custoFuturo = custoAtual * Math.pow(1 + inflacaoAa, anos);

    /* 2. Patrimônio acumulado (aportes mensais + patrimônio inicial)
          FV = PV*(1+r)^n  +  PMT*[(1+r)^n - 1] / r
          onde r = rendimento mensal equivalente */
    var rendMensal = Math.pow(1 + rendAnualPct, 1 / 12) - 1;
    var fatorCrescimento = Math.pow(1 + rendMensal, meses);
    var patFinal;
    if (rendMensal === 0) {
      patFinal = patAtual + aporteMensal * meses;
    } else {
      patFinal = patAtual * fatorCrescimento
               + aporteMensal * ((fatorCrescimento - 1) / rendMensal);
    }

    /* 3. Renda mensal sustentável (regra de retirada) */
    var rendaMensal = patFinal * taxaRetirada / 12;
    var rendaMensalPresente = rendaMensal / Math.pow(1 + inflacaoAa, anos);

    /* 4. Patrimônio necessário para cobrir o custo de vida */
    var patNecessario = (custoFuturo * 12) / taxaRetirada;

    /* 5. Indicadores extras */
    var gap = rendaMensal - custoFuturo;
    var rendimentoReal = ((1 + rendAnualPct) / (1 + inflacaoAa) - 1) * 100;
    var rendMensalPct  = rendMensal * 100;  /* já em % */

    /* Encontrar primeiro ano onde acumulado >= necessário */
    var idadePossivel = null;
    var patNecessarioPossivel = null;
    for (var i = 0; i <= anos; i++) {
      var m_i = i * 12;
      var fator_i = Math.pow(1 + rendMensal, m_i);
      var p_i;
      if (rendMensal === 0) {
        p_i = patAtual + aporteMensal * m_i;
      } else {
        p_i = patAtual * fator_i + aporteMensal * ((fator_i - 1) / rendMensal);
      }
      var custo_i = custoAtual * Math.pow(1 + inflacaoAa, i);
      var necessario_i = (custo_i * 12) / taxaRetirada;
      if (p_i >= necessario_i) {
        idadePossivel = idade + i;
        patNecessarioPossivel = necessario_i;
        break;
      }
    }

    return {
      anos:         anos,
      meses:        meses,
      custoFuturo:  custoFuturo,
      patFinal:     patFinal,
      patNecessario:patNecessario,
      rendaMensal:  rendaMensal,
      rendaMensalPresente: rendaMensalPresente,
      gap:          gap,
      rendimentoReal: rendimentoReal,
      rendAa:       rendAnualPct,
      rendMensal:   rendMensal,
      taxaRetirada: taxaRetirada,
      inflacaoAa:   inflacaoAa,
      custoAtual:   custoAtual,
      patAtual:     patAtual,
      aporteMensal: aporteMensal,
      idade:        idade,
      idadeApos:    idadeApos,
      idadePossivel:         idadePossivel,
      patNecessarioPossivel: patNecessarioPossivel,
    };
  }

  /* ── Renderização dos resultados ── */
  function renderizar(r) {
    /* Métricas */
    $id("res-custo").textContent      = fmtBRL(r.custoFuturo);
    $id("res-custo-sub").textContent  = fmtBRL(r.custoAtual) + " corrigido pela inflação aos " + r.idadeApos + " anos";
    $id("res-patrimonio").textContent = fmtBRLCompact(r.patFinal);
    $id("res-renda").textContent      = fmtBRL(r.rendaMensal);
    $id("res-renda-sub").textContent  = "(equivalente a " + fmtBRL(r.rendaMensalPresente) + " no presente)";
    $id("res-necessario").textContent = fmtBRLCompact(r.patNecessario);

    /* Info strip */
    $id("info-anos").textContent      = r.anos + " anos";
    $id("info-rendMensal").textContent = fmtPct((Math.pow(1 + r.rendAa, 1/12) - 1) * 100, 3) + " a.m.";
    if (r.idadePossivel !== null) {
      $id("info-possivel").textContent = r.idadePossivel + " anos (" + fmtBRLCompact(r.patNecessarioPossivel) + ")";
    } else {
      $id("info-possivel").textContent = "Não atinge";
    }
    var gapSign = r.gap >= 0 ? "+" : "";
    $id("info-gap").textContent       = gapSign + fmtBRL(r.gap) + "/mês";
    $id("info-real").textContent      = fmtPct(r.rendimentoReal, 2) + " a.a. real";

    /* Verdict */
    var cobertura = (r.rendaMensal / r.custoFuturo * 100).toFixed(1).replace(".", ",");
    var vEl   = $id("verdict");
    var vIcon = $id("verdict-icon");
    var vText = $id("verdict-text");

    if (r.gap >= 0) {
      vEl.className   = "verdict ok";
      vIcon.textContent = "✓";
      vText.innerHTML = "<strong>Patrimônio suficiente.</strong> A renda de "
        + fmtBRL(r.rendaMensal) + "/mês cobre o custo de vida de "
        + fmtBRL(r.custoFuturo) + " com folga de "
        + fmtBRL(r.gap) + "/mês (" + cobertura + "% de cobertura).";
    } else {
      vEl.className   = "verdict fail";
      vIcon.textContent = "⚠";
      vText.innerHTML = "<strong>Patrimônio insuficiente.</strong> A renda projetada de "
        + fmtBRL(r.rendaMensal) + "/mês cobre apenas " + cobertura
        + "% do custo de vida de " + fmtBRL(r.custoFuturo)
        + ". Faltam " + fmtBRL(Math.abs(r.gap)) + "/mês.";
    }

    /* Gráfico */
    desenharGrafico(r);
  }

  function setVerdictError(msg) {
    var vEl = $id("verdict");
    vEl.className = "verdict fail";
    $id("verdict-icon").textContent = "⚠";
    $id("verdict-text").textContent = msg;
  }

  /* ── Gráfico (Canvas 2D puro) ── */
  var ultimosDados = null;
  var hoverIndex = null;

  function desenharGrafico(r) {
    /* Montar série anual */
    var labels = [];
    var serieAcumulado  = [];
    var serieNecessario = [];

    for (var i = 0; i <= r.anos; i++) {
      labels.push(r.idade + i);
      var m = i * 12;
      var fator = Math.pow(1 + r.rendMensal, m);
      var p;
      if (r.rendMensal === 0) {
        p = r.patAtual + r.aporteMensal * m;
      } else {
        p = r.patAtual * fator + r.aporteMensal * ((fator - 1) / r.rendMensal);
      }
      var custoI      = r.custoAtual * Math.pow(1 + r.inflacaoAa, i);
      var necessarioI = (custoI * 12) / r.taxaRetirada;
      serieAcumulado.push(Math.round(p));
      serieNecessario.push(Math.round(necessarioI));
    }

    ultimosDados = { labels: labels, acumulado: serieAcumulado, necessario: serieNecessario };
    renderizarCanvas();
  }

  function renderizarCanvas() {
    if (!ultimosDados) return;

    var canvas = $id("chart");
    var wrap   = canvas.parentElement;
    var W      = wrap.clientWidth;
    var H      = wrap.clientHeight;

    /* Ajusta resolução para telas Retina */
    var dpr    = window.devicePixelRatio || 1;
    canvas.width  = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width  = W + "px";
    canvas.style.height = H + "px";

    var ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    var d = ultimosDados;
    var n = d.labels.length;

    /* Área de plotagem */
    var padTop    = 16;
    var padRight  = 16;
    var padBottom = 36;
    var padLeft   = 72;
    var plotW     = W - padLeft - padRight;
    var plotH     = H - padTop  - padBottom;

    /* Escala Y */
    var allVals = d.acumulado.concat(d.necessario);
    var maxVal  = Math.max.apply(null, allVals) * 1.08;
    var minVal  = 0;

    function toX(i) {
      return padLeft + (i / (n - 1)) * plotW;
    }

    function toY(v) {
      return padTop + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;
    }

    /* Grid lines + labels Y */
    var ticks = 5;
    ctx.font         = "11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.textAlign    = "right";
    ctx.textBaseline = "middle";

    for (var t = 0; t <= ticks; t++) {
      var val = minVal + (maxVal - minVal) * (t / ticks);
      var yy  = toY(val);

      ctx.strokeStyle = "rgba(0,0,0,0.07)";
      ctx.lineWidth   = 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, yy);
      ctx.lineTo(padLeft + plotW, yy);
      ctx.stroke();

      ctx.fillStyle = "#9a9a95";
      ctx.fillText(fmtBRLCompact(val), padLeft - 6, yy);
    }

    /* Labels X */
    var maxLabels = Math.floor(plotW / 44);
    var step      = Math.ceil(n / maxLabels);
    ctx.textAlign    = "center";
    ctx.textBaseline = "top";

    for (var i = 0; i < n; i++) {
      if (i % step !== 0 && i !== n - 1) continue;
      var xx = toX(i);
      ctx.fillStyle = "#9a9a95";
      ctx.fillText(d.labels[i], xx, padTop + plotH + 8);
    }

    /* Área + linha: necessário (vermelho) */
    desenharSerie(ctx, d.necessario, n, toX, toY, "rgba(226,75,74,0.12)", "#e24b4a", [6, 4]);

    /* Área + linha: acumulado (azul) */
    desenharSerie(ctx, d.acumulado,  n, toX, toY, "rgba(50,102,173,0.12)", "#3266ad", null);

    /* Eixos */
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.lineWidth   = 0.5;
    ctx.beginPath();
    ctx.moveTo(padLeft, padTop);
    ctx.lineTo(padLeft, padTop + plotH);
    ctx.lineTo(padLeft + plotW, padTop + plotH);
    ctx.stroke();

    /* Hover vertical line, intersection dots and tooltip */
    if (hoverIndex !== null && hoverIndex >= 0 && hoverIndex < n) {
      var hX = toX(hoverIndex);

      // Vertical guide line
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth   = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hX, padTop);
      ctx.lineTo(hX, padTop + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Intersection dots
      var yNec = toY(d.necessario[hoverIndex]);
      ctx.beginPath();
      ctx.arc(hX, yNec, 6, 0, 2 * Math.PI);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#e24b4a";
      ctx.lineWidth = 2;
      ctx.stroke();

      var yAcum = toY(d.acumulado[hoverIndex]);
      ctx.beginPath();
      ctx.arc(hX, yAcum, 6, 0, 2 * Math.PI);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#3266ad";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tooltip positioning
      var toolW = 180;
      var toolH = 62;
      var toolX = hX - toolW / 2;
      if (toolX < padLeft + 4) toolX = padLeft + 4;
      if (toolX + toolW > padLeft + plotW - 4) toolX = padLeft + plotW - 4;
      var toolY = padTop + 8; // near top of plot area

      // Draw tooltip container with flat rect and shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.08)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.rect(toolX, toolY, toolW, toolH);
      ctx.fill();

      // Reset shadow
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      ctx.strokeStyle = "rgba(0, 0, 0, 0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Draw tooltip text
      ctx.textAlign = "left";
      ctx.textBaseline = "top";

      ctx.font = "bold 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillStyle = "#1a1a18";
      ctx.fillText("Idade: " + d.labels[hoverIndex] + " anos", toolX + 10, toolY + 8);

      ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      
      // Blue legend dot
      ctx.fillStyle = "#3266ad";
      ctx.beginPath();
      ctx.arc(toolX + 14, toolY + 28, 4, 0, 2 * Math.PI);
      ctx.fill();

      ctx.fillStyle = "#1a1a18";
      ctx.fillText("Acumulado: " + fmtBRL(d.acumulado[hoverIndex]), toolX + 24, toolY + 24);

      // Red legend dot
      ctx.fillStyle = "#e24b4a";
      ctx.beginPath();
      ctx.arc(toolX + 14, toolY + 44, 4, 0, 2 * Math.PI);
      ctx.fill();

      ctx.fillStyle = "#1a1a18";
      ctx.fillText("Necessário: " + fmtBRL(d.necessario[hoverIndex]), toolX + 24, toolY + 40);
    }
  }

  function desenharSerie(ctx, serie, n, toX, toY, fillColor, strokeColor, dash) {
    /* Área preenchida */
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var x = toX(i), y = toY(serie[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.lineTo(toX(n - 1), toY(0));
    ctx.lineTo(toX(0), toY(0));
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    /* Linha */
    ctx.beginPath();
    ctx.setLineDash(dash || []);
    ctx.lineWidth = 2;
    ctx.strokeStyle = strokeColor;
    for (var j = 0; j < n; j++) {
      var xj = toX(j), yj = toY(serie[j]);
      if (j === 0) ctx.moveTo(xj, yj); else ctx.lineTo(xj, yj);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* ── Formatador de Entrada Monetária ── */
  function formatarEntrada(id) {
    var el = $id(id);
    var val = el.value;
    if (!val) return;

    var selectionStart = el.selectionStart;
    var digitsBeforeCursor = val.substring(0, selectionStart).replace(/\D/g, "").length;

    var cleanVal = val.replace(/\D/g, "");

    // Evita múltiplos zeros à esquerda
    if (/^0+$/.test(cleanVal)) {
      cleanVal = "0";
    } else {
      cleanVal = cleanVal.replace(/^0+/, "");
    }

    if (cleanVal === "") {
      el.value = "";
      return;
    }

    var numVal = parseInt(cleanVal, 10);
    var formatted = numVal.toLocaleString("pt-BR");
    el.value = formatted;

    var newSelectionStart = 0;
    var digitsSeen = 0;
    for (var i = 0; i < formatted.length; i++) {
      if (formatted[i] >= "0" && formatted[i] <= "9") {
        digitsSeen++;
      }
      newSelectionStart++;
      if (digitsSeen === digitsBeforeCursor) {
        break;
      }
    }
    el.setSelectionRange(newSelectionStart, newSelectionStart);
  }

  /* ── Loop principal ── */
  function atualizar() {
    var r = calcular();
    if (r) renderizar(r);
  }

  /* ── Redimensionamento ── */
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderizarCanvas, 80);
  });

  /* ── Inicialização ── */
  var campos = ["inflacao", "custo", "patrimonio", "aporte",
                "rendimento", "idade", "idadeApos", "retirada"];

  campos.forEach(function (id) {
    if (["custo", "patrimonio", "aporte"].indexOf(id) !== -1) {
      $id(id).addEventListener("input", function () {
        formatarEntrada(id);
      });
    }
    $id(id).addEventListener("input", atualizar);
  });

  /* ── Interação com o Gráfico (Hover) ── */
  var canvasEl = $id("chart");

  canvasEl.addEventListener("mousemove", function (e) {
    if (!ultimosDados) return;
    var rect = canvasEl.getBoundingClientRect();
    var mx = e.clientX - rect.left;

    var padLeft   = 72;
    var padRight  = 16;
    var W         = rect.width;
    var plotW     = W - padLeft - padRight;
    var n         = ultimosDados.labels.length;

    if (mx >= padLeft - 8 && mx <= padLeft + plotW + 8) {
      var i = Math.round(((mx - padLeft) / plotW) * (n - 1));
      if (i < 0) i = 0;
      if (i >= n) i = n - 1;

      if (i !== hoverIndex) {
        hoverIndex = i;
        renderizarCanvas();
      }
    } else {
      if (hoverIndex !== null) {
        hoverIndex = null;
        renderizarCanvas();
      }
    }
  });

  canvasEl.addEventListener("mouseleave", function () {
    if (hoverIndex !== null) {
      hoverIndex = null;
      renderizarCanvas();
    }
  });

  atualizar();
})();
