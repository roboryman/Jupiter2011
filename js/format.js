/* ============================================================================
 *  NUMBER & TIME FORMATTING  (js/format.js)
 * ============================================================================
 *  J.fmt(n)       -> "1,234" / "12.35M" / "1.23e45" depending on the setting
 *  J.fmtRate(n)   -> like fmt but keeps one decimal for small rates ("0.2")
 *  J.fmtTime(s)   -> "1h 02m" style durations
 *  J.fmtClock(s)  -> "00:12:34" VHS tape counter style
 *
 *  Notation modes (Settings > Number format):
 *    auto        suffixes up to Dc (10^33), then scientific
 *    suffix      suffixes all the way up (to 10^63), then scientific
 *    scientific  1.23e15 from one million upward
 *    engineering 12.3e15 (exponent always a multiple of 3) from one million upward
 * ========================================================================== */

window.J = window.J || {};

(function () {
  // Short-scale suffixes. Index i means 10^(3*i).
  const SUFFIXES = [
    '', 'k', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No',              // up to 10^30
    'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc', // up to 10^60
    'Vg',                                                                  // 10^63
  ];
  const AUTO_SUFFIX_LIMIT = 11;   // in auto mode, suffixes are used up to SUFFIXES[11] = Dc

  // Current mode; set from settings by ui.js
  J.numberMode = 'auto';

  function commas(n) {
    return Math.floor(n).toLocaleString('en-US');
  }

  function mantissa(m) {
    // 2 decimals below 100, 1 decimal from 100 up: 1.23, 12.35, 123.5
    return m < 100 ? m.toFixed(2) : m.toFixed(1);
  }

  function scientific(n) {
    const e = Math.floor(Math.log10(n));
    let m = n / Math.pow(10, e);
    if (m >= 9.995) { m = 1; return '1.00e' + (e + 1); } // rounding edge case
    return m.toFixed(2) + 'e' + e;
  }

  function engineering(n) {
    let e = Math.floor(Math.log10(n));
    e = e - (((e % 3) + 3) % 3);
    const m = n / Math.pow(10, e);
    return mantissa(m) + 'e' + e;
  }

  function suffix(n, limit) {
    const tier = Math.floor(Math.log10(n) / 3);
    if (tier > limit) return scientific(n);
    let m = n / Math.pow(10, tier * 3);
    if (m >= 999.95 && tier + 1 <= limit) { // avoid "1000.0k"
      return mantissa(m / 1000) + SUFFIXES[tier + 1];
    }
    return mantissa(m) + SUFFIXES[tier];
  }

  /**
   * Format an amount. Whole numbers below 100,000 get commas ("12,345").
   * Above that, the chosen notation kicks in.
   */
  J.fmt = function (n, mode) {
    mode = mode || J.numberMode;
    if (n === Infinity) return '∞';
    if (typeof n !== 'number' || isNaN(n)) return '0';
    if (n < 0) return '-' + J.fmt(-n, mode);
    if (n < 1e5) return commas(n);
    switch (mode) {
      case 'scientific':  return n < 1e6 ? commas(n) : scientific(n);
      case 'engineering': return n < 1e6 ? commas(n) : engineering(n);
      case 'suffix':      return suffix(n, SUFFIXES.length - 1);
      default:            return suffix(n, AUTO_SUFFIX_LIMIT);
    }
  };

  /** Like fmt, but small values keep one decimal place ("0.2", "12.5"). */
  J.fmtRate = function (n, mode) {
    if (typeof n !== 'number' || isNaN(n)) return '0';
    if (n > 0 && n < 100) {
      const s = n < 10 ? n.toFixed(1) : n.toFixed(1);
      return s.endsWith('.0') ? s.slice(0, -2) : s;
    }
    return J.fmt(n, mode);
  };

  /** Duration for humans: "45s", "3m 12s", "1h 04m". */
  J.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm';
    if (m > 0) return m + 'm ' + String(s).padStart(2, '0') + 's';
    return s + 's';
  };

  /** VHS tape counter: "0:12:34". */
  J.fmtClock = function (sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  };

  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  /** A story date (a Date, read as UTC): "28 NOV 2008". */
  J.fmtDate = function (d) {
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  };

  /** A long stretch of story time: "2 years 55 days", "1 year", "40 days". */
  J.fmtDays = function (days) {
    days = Math.max(0, Math.ceil(days));
    const y = Math.floor(days / 365), d = days % 365;
    const parts = [];
    if (y) parts.push(y + (y === 1 ? ' year' : ' years'));
    if (d || !y) parts.push(d + (d === 1 ? ' day' : ' days'));
    return parts.join(' ');
  };

  /** Replace {key} placeholders in a template string. */
  J.tpl = function (str, vars) {
    return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
  };
})();
