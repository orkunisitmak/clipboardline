'use strict';
const dns = require('node:dns').promises;
const net = require('node:net');
const http = require('node:http');
const https = require('node:https');
const graphemes = new Intl.Segmenter('en', {granularity: 'grapheme'});
// Cut on whole characters like Swift's String.prefix, never through a surrogate pair.
function prefix(text, count) { let out = '', n = 0; for (const {segment} of graphemes.segment(text)) { if (n++ === count) break; out += segment; } return out; }
function publicAddress(address) {
  if (address.startsWith('::ffff:')) return publicAddress(address.slice(7));
  if (net.isIP(address) === 4) {
    const p = address.split('.').map(Number); const [a,b,c] = p;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
  }
  if (net.isIP(address) === 6) {
    const halves=address.toLowerCase().split('::');let left=halves[0]?halves[0].split(':'):[],right=halves[1]?halves[1].split(':'):[];
    const expand=parts=>parts.flatMap(part=>part.includes('.')?(()=>{const bytes=part.split('.').map(Number);return[((bytes[0]<<8)|bytes[1]).toString(16),((bytes[2]<<8)|bytes[3]).toString(16)];})():[part]);
    left=expand(left);right=expand(right);const words=[...left,...Array(8-left.length-right.length).fill('0'),...right].map(value=>parseInt(value,16));
    return (words[0]&0xe000)===0x2000 && !(words[0]===0x2001&&((words[1]&0xfe00)===0||words[1]===0x0db8)) && words[0]!==0x2002 && !(words[0]===0x3fff&&(words[1]&0xf000)===0);
  }
  return false;
}
// Everything publicURL can refuse without a DNS lookup.
function literalDestination(url) {
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port && !['80', '443'].includes(url.port) ||
      /(^localhost$|\.(local|internal|home|localhost|test|invalid)$)/.test(host)) throw new Error('Only public HTTP(S) destinations are allowed');
  if (net.isIP(host) && !publicAddress(host)) throw new Error('Private network destinations are blocked');
  return host;
}
async function publicURL(input, resolver = dns.lookup) {
  const url = new URL(input); const host = literalDestination(url);
  const addresses = net.isIP(host) ? [{address: host, family: net.isIP(host)}] : await resolver(host, {all: true, verbatim: true});
  if (!addresses.length || addresses.some(value => !publicAddress(value.address))) throw new Error('Private network destinations are blocked');
  return {url, address: addresses[0]};
}
async function boundedFetch(input, {maximum = 512 * 1024, redirects = 3, resolver, timeout = 8000, deadline, guard} = {}) {
  if(guard)guard(new URL(input));
  // `deadline` is a duration for the whole call chain: fix the end once, redirects get only what is left, DNS counts too.
  const end = deadline ? Date.now() + deadline : 0, remaining = () => end - Date.now(), expired = () => new Error('Network request timed out');
  let wait; const resolving = publicURL(input, resolver);
  const {url, address} = deadline ? await Promise.race([resolving, new Promise((_, fail) => { wait = setTimeout(() => fail(expired()), deadline); })]).finally(() => clearTimeout(wait)) : await resolving;
  if (deadline && remaining() <= 0) throw expired();
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).get(url, {
      headers: {'User-Agent': 'ClipBoardLine/1.7.0', Accept: '*/*'},
      lookup: (_hostname, options, callback) => options.all ? callback(null, [address]) : callback(null, address.address, address.family),
      timeout
    }, response => {
      if ([301,302,303,307,308].includes(response.statusCode)) {
        response.resume(); if (!redirects || !response.headers.location) { reject(new Error('Too many redirects')); return; }
        let next; try { next = new URL(response.headers.location, url).href; } catch { reject(new Error('Invalid redirect location')); return; }
        const left = deadline && remaining(); if (deadline && left <= 0) { reject(expired()); return; }
        boundedFetch(next, {maximum, redirects: redirects - 1, resolver, timeout, deadline: left, guard}).then(resolve, reject); return;
      }
      if (response.statusCode !== 200 || Number(response.headers['content-length'] || 0) > maximum) { response.destroy(); reject(new Error('Remote response is unavailable or too large')); return; }
      const blocks = []; let length = 0;
      response.on('data', block => { length += block.length; if (length > maximum) { response.destroy(new Error('Response exceeds size limit')); } else blocks.push(block); });
      response.on('error', reject); response.on('end', () => resolve({bytes: Buffer.concat(blocks), url: url.href, type: String(response.headers['content-type'] || '')}));
    });
    request.on('timeout', () => request.destroy(new Error('Network request timed out'))); request.on('error', reject);
    // `timeout` is an idle-socket limit; a server dripping one byte per interval never trips it.
    if (deadline) { const timer = setTimeout(() => request.destroy(expired()), remaining()); request.once('close', () => clearTimeout(timer)); }
  });
}
function metadataGuard(url){
  if(url.protocol!=='https:')throw new Error('Automatic link metadata requires HTTPS.');
  // As on macOS, only named hosts are fetched: no IP literals and no trailing-dot hosts.
  if(net.isIP(url.hostname.replace(/^\[|\]$/g,''))||url.hostname.endsWith('.'))throw new Error('Automatic link metadata needs a named host.');
  const sensitive=new Set(['token','accesstoken','refreshtoken','idtoken','apikey','auth','authorization','authentication','authtoken','code','signature','sig','session','sessionid','state','password','secret','clientsecret','credential','credentials','accesskeyid','key','keypairid','policy','verifier','jwt','bearer']);
  for(const key of url.searchParams.keys()){const normalized=key.toLowerCase().replace(/[^a-z0-9]/g,'');if(/^(xamz|xgoog|oauth)/.test(normalized)||sensitive.has(normalized))throw new Error('Sensitive link parameters are not fetched automatically.');}
}
function metadataFetch(input,options={}){return boundedFetch(input,{deadline:20000,...options,guard:metadataGuard});}
function thumbnailFetch(input,options={}){return metadataFetch(input,{...options,maximum:5*1024*1024});}
const NAMED_ENTITIES = {amp:'&',quot:'"',lt:'<',gt:'>',apos:'\'',nbsp:' ',ccedil:'ç',Ccedil:'Ç',ouml:'ö',Ouml:'Ö',uuml:'ü',Uuml:'Ü',gbreve:'ğ',Gbreve:'Ğ',scedil:'ş',Scedil:'Ş',inodot:'ı',Idot:'İ',acirc:'â',icirc:'î',ucirc:'û',auml:'ä',Auml:'Ä',szlig:'ß',eacute:'é',Eacute:'É',egrave:'è',agrave:'à',aacute:'á',iacute:'í',oacute:'ó',uacute:'ú',ntilde:'ñ',ndash:'–',mdash:'—',hellip:'…',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',laquo:'«',raquo:'»',bull:'•',middot:'·',copy:'©',reg:'®',trade:'™',euro:'€',pound:'£'};
const ENTITY = new RegExp(`&(?:#(\\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(${Object.keys(NAMED_ENTITIES).join('|')}));`, 'g');
// Titles such as "It&#8217;s" or "A&#x2F;B" must not show raw references.
// Invalid or control code points stay literal rather than injecting text.
const entities = value => value.replace(ENTITY, (match, decimal, hex, name) => {
  if (name) return NAMED_ENTITIES[name];
  const code = decimal ? Number(decimal) : parseInt(hex, 16);
  return code > 0x1f && code <= 0x10ffff && !(code >= 0x7f && code <= 0x9f) && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
});
// Turkish pages are often still windows-1254 / ISO-8859-9; encoding sniffing order: BOM, header, XML declaration (XHTML only), early <meta charset>.
function decodeHTML(bytes, type = '') {
  const head = bytes.subarray(0, 2048).toString('latin1'), known = label => { try { return new TextDecoder(label).encoding; } catch { return ''; } };
  // Encoding sniffing order: BOM, Content-Type charset parameter, XML declaration (XHTML), meta charset; unknown labels fall through.
  const declared = metaCharsetLabels(head).map(value => /^utf-16/i.test(value.trim()) ? 'utf-8' : value.trim()), label = [
    bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 'utf-8' : '',
    /(?:^|;)\s*charset\s*=\s*["']?([\w.:-]+)/i.exec(type)?.[1],
    /application\/xhtml\+xml/i.test(type) ? /^\s*<\?xml[^>]*\sencoding\s*=\s*["']([\w.:-]+)/i.exec(head)?.[1] : '',
    // A meta declaration of UTF-16 cannot be true for ASCII-compatible markup; HTML treats it as UTF-8.
    ...declared
  ].map(value => value && known(value)).find(Boolean);
  if (label) return new TextDecoder(label).decode(bytes);
  try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}
// Bidirectional marks, embeddings, overrides and isolates can reorder a title to spoof another one; joiners stay.
// As on macOS, drop control characters except whitespace (U+0085 counts as whitespace).
const collapse = value => value.replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u0084\u0086-\u009f\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').replace(/[\s\u0085]+/g, ' ').trim();
// Returns where the `…>` tag body starting at `start` ends, or -1 for a body longer than `limit` characters.
// Starts must not decrease: every tag shares the next '>' instead of rescanning for it, so a page of unclosed tags
// costs one pass, not one per tag (#39). With `quoted`, a '>' inside a quoted attribute value belongs to the value;
// a tag whose quotes do not close within `limit` ends at its first '>' instead. Quoted scans of tags that fail can
// overlap, so together they get a fixed number of steps to keep the pass linear.
function tagEnds(html, limit, quoted = false) {
  let close = -1, steps = quoted ? 4 * 512 * 1024 : 0;
  return start => {
    if (close < start) { close = html.indexOf('>', start); if (close < 0) close = Infinity; }
    if (close === Infinity) return -1;
    for (let index = start, quote = ''; index < html.length && index - start <= limit && steps-- > 0; index++) {
      const char = html[index];
      if (quote) { if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === '>') return index;
      else if (char === '<') break;
    }
    return close - start > limit ? -1 : close;
  };
}
// Yields [start, end] of each `opening…>` tag body, ended as tagEnds ends it.
function* tags(html, opening, limit, quoted = false) {
  const pattern = new RegExp(opening, 'gi'), endOf = tagEnds(html, limit, quoted);
  for (let match; (match = pattern.exec(html));) {
    const start = pattern.lastIndex, end = endOf(start);
    if (end >= 0) { yield [start, end]; pattern.lastIndex = end + 1; }
  }
}
const metaTag = '<meta\\b', metaLimit = 4096, titleLimit = 8192;
// macOS counts Unicode scalars, not UTF-16 code units; a scalar beyond the BMP takes two units here.
function titleLengthAtMost(html, start, end, limit) {
  const units = end - start;
  if (units <= limit) return true;
  if (units > limit * 2) return false;
  let scalars = 0;
  for (let index = start; index < end; index++) {
    if (++scalars > limit) return false;
    const code = html.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) { const next = html.charCodeAt(index + 1); if (next >= 0xdc00 && next <= 0xdfff) index++; }
  }
  return true;
}
// The first <title> whose closing tag (with optional whitespace before '>', as on macOS) follows within 8192 scalars.
// As in withoutNonMetadata, the name ends only at ASCII whitespace, '/' or '>', so <title-widget> is an ordinary
// element. Each title tag reuses the </title> found last while it is still ahead, so a page of title tags that are
// never closed costs one pass, not one per tag.
function titleText(html) {
  const ending = /<\/title[\p{White_Space}]*>/giu; let end = -1;
  for (const [, close] of tags(html, '<title(?=[\\t\\n\\f\\r />])', Infinity, true)) {
    if (end <= close) { ending.lastIndex = close + 1; end = ending.exec(html)?.index ?? -1; }
    if (end < 0) return '';
    if (titleLengthAtMost(html, close + 1, end, titleLimit)) return html.slice(close + 1, end);
  }
  return '';
}
function meta(html, name) {
  for (const [start, close] of tags(html, metaTag, metaLimit, true)) {
    const attributes = {};
    // A name without a value still consumes its whole run, so a long run is not retried from every character.
    for (const attr of html.slice(start, close).matchAll(/([A-Za-z_:][A-Za-z0-9_:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      const value = attr[2] ?? attr[3] ?? attr[4]; if (value !== undefined) attributes[attr[1].toLowerCase()] = value;
    }
    if ([attributes.property, attributes.name].some(key => String(key).toLowerCase() === name)) return entities(attributes.content || '');
  }
  return '';
}
// Comments and script, style and textarea elements never supply the title or image. As in a browser, an unclosed one
// hides the rest of the page; a script, style or textarea start tag that never gets its '>' starts nothing. A name
// counts only before ASCII whitespace, '/' or '>', so <script-widget> is an ordinary element. A meta tag is kept whole,
// ending where meta() ends it, so a marker inside one of its quoted values starts nothing. Every other start tag is
// read whole too (see startTagEnd), so a marker inside any quoted attribute value starts nothing and a quoted '>'
// does not end a block's start tag. Every search resumes from the last one, so the pass stays linear.
function withoutNonMetadata(html, onMetaTag) {
  const opener = new RegExp(`(${metaTag})|<(?:(!--)|(script|style|textarea)(?=[\\t\\n\\f\\r />])|[a-z][^\\t\\n\\f\\r />]*)`, 'gi');
  const metaEnd = tagEnds(html, metaLimit, true), found = new Map();
  const lastQuote = {'"': html.lastIndexOf('"'), "'": html.lastIndexOf("'")};
  // Scan states: 0 outside a value, 1 after '=', 2 inside "…", 3 inside '…', 4 after a quote that never closes, which
  // is text, so the tag ends at the next '>'. `failed` marks, per index, the states a scan that never found its '>'
  // passed through; the scan is deterministic, so a later scan reaching one fails too.
  const failed = new Uint8Array(html.length);
  const advance = (index, state) => {
    const char = html[index];
    if (state === 2 || state === 3) return char === (state === 2 ? '"' : "'") ? 0 : state;
    if (char === '>') return -1;
    if (state === 4) return 4;
    if (char === '=') return 1;
    if (char === ' ' || char === '\t' || char === '\n' || char === '\f' || char === '\r') return state;
    // A quote opens a value only after '='; one with no identical quote later in the page is text.
    if (state === 1 && (char === '"' || char === "'")) return lastQuote[char] > index ? (char === '"' ? 2 : 3) : 4;
    return 0;
  };
  // Where the start tag whose attributes begin at `start` ends: the first '>' outside a quoted value, or -1.
  const startTagEnd = start => {
    let index = start, state = 0;
    for (; index < html.length && !(failed[index] & (1 << state)); index++) {
      const nextState = advance(index, state); if (nextState < 0) return index; state = nextState;
    }
    for (let at = start, mark = 0; at < index; at++) { failed[at] |= 1 << mark; mark = advance(at, mark); }
    return -1;
  };
  // The first match of `source` at or after `from`; the last match is reused while it is still ahead.
  const next = (source, from) => {
    let last = found.get(source);
    if (!last || (last.index >= 0 && last.index < from)) {
      const pattern = new RegExp(source, 'gi'); pattern.lastIndex = from; const match = pattern.exec(html);
      found.set(source, last = match ? {index: match.index, end: match.index + match[0].length} : {index: -1});
    }
    return last;
  };
  let kept = '', from = 0;
  for (let match; (match = opener.exec(html));) {
    const body = opener.lastIndex; let stop;
    if (match[1]) {
      let end = metaEnd(body);
      // A meta tag meta() does not read is an ordinary start tag.
      if (end < 0) { let name = body; while (name < html.length && !/[\t\n\f\r />]/.test(html[name])) name++; end = startTagEnd(name); }
      if (end < 0) { onMetaTag?.(html.slice(match.index), match.index); break; }
      onMetaTag?.(html.slice(match.index, end + 1), match.index);
      opener.lastIndex = end + 1; continue;
    }
    if (match[2]) {
      // <!--> and <!---> are empty comments; any other comment ends at the first --> or --!>.
      if (html[body] === '>') stop = body + 1; else if (html.startsWith('->', body)) stop = body + 2;
      else stop = next('--!?>', body).end ?? html.length;
    } else if (match[3]) {
      const end = startTagEnd(body); if (end < 0) continue;
      stop = next(`</${match[3].toLowerCase()}[\\t\\n\\f\\r ]*>`, end + 1).end ?? html.length;
    } else {
      // Any other start tag is skipped whole; one that never ends lets nothing after it start a block.
      const end = startTagEnd(body); if (end < 0) break;
      opener.lastIndex = end + 1; continue;
    }
    kept += html.slice(from, match.index); from = opener.lastIndex = stop;
  }
  return kept + html.slice(from);
}
function metaCharsetLabels(html) {
  const labels = [];
  withoutNonMetadata(html, (tag, start) => {
    const source = tag.slice(5, Math.max(5, 2048 - start));
    const attributes = {};
    let index = 0;
    const whitespace = char => char === ' ' || char === '\t' || char === '\n' || char === '\f' || char === '\r';
    while (index < source.length) {
      while (index < source.length && (whitespace(source[index]) || source[index] === '/')) index++;
      const nameStart = index;
      while (index < source.length && !whitespace(source[index]) && source[index] !== '=' && source[index] !== '>') index++;
      if (index === nameStart) { index++; continue; }
      const name = source.slice(nameStart, index).toLowerCase();
      while (index < source.length && whitespace(source[index])) index++;
      if (source[index] !== '=') continue;
      index++;
      while (index < source.length && whitespace(source[index])) index++;
      const quote = source[index] === '"' || source[index] === "'" ? source[index++] : '';
      const valueStart = index;
      if (quote) {
        while (index < source.length && source[index] !== quote) index++;
        if (index === source.length) break;
        if (!Object.hasOwn(attributes, name)) attributes[name] = source.slice(valueStart, index);
        index++;
      } else {
        while (index < source.length && !whitespace(source[index]) && source[index] !== '>') index++;
        if (!Object.hasOwn(attributes, name)) attributes[name] = source.slice(valueStart, index);
      }
    }
    const charset = attributes.charset?.trim();
    if (charset) labels.push(charset);
    else if (attributes['http-equiv']?.trim().toLowerCase() === 'content-type') {
      // Unlike the header, meta content needs no semicolon before charset ("text/html charset=windows-1254").
      const match = /(?:^|[;\s])charset\s*=\s*["']?([\w.:-]+)/i.exec(attributes.content || '');
      if (match) labels.push(match[1].trim());
    }
  });
  return labels;
}
// Match macOS LinkIdentity.youtubeID and youtubeVideoID() in renderer.js: an 11-character video ID from watch?v= or watch/?v=,
// youtu.be/<id>, /shorts/<id>, /embed/<id> or /live/<id>. Anything else on YouTube uses the HTML metadata path.
function youtubeVideoID(url) {
  const host = url.hostname.toLowerCase(); let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) id = /^\/watch\/?$/.test(url.pathname) ? url.searchParams.get('v') : /^\/(?:shorts|live|embed)\//.test(url.pathname) ? url.pathname.split('/')[2] : null;
  return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
}
async function linkMetadata(input, fetcher = metadataFetch) {
  metadataGuard(new URL(input));
  const url = new URL(input); const videoID = youtubeVideoID(url);
  if (videoID) {
    // As on macOS, oEmbed is always asked about the canonical watch URL, so no fragment or tracking parameter leaves the device.
    const response = await fetcher('https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + videoID) + '&format=json', {maximum: 64 * 1024});
    const data = JSON.parse(response.bytes.toString('utf8'));
    if(!data||typeof data!=='object'||Array.isArray(data))return{title:url.hostname,author:'',thumbnail:''};
    let thumbnail = '';
    if (typeof data.thumbnail_url === 'string' && data.thumbnail_url.trim()) {
      try {
        const image = new URL(data.thumbnail_url);
        const host = image.hostname.toLowerCase();
        metadataGuard(image); literalDestination(image);
        if (host.endsWith('.ytimg.com')) thumbnail = image.href;
      } catch {}
    }
    const title = typeof data.title === 'string' ? prefix(collapse(data.title), 500) : '';
    const author = typeof data.author_name === 'string' ? prefix(collapse(data.author_name), 200) : '';
    return {title: title || url.hostname, author, thumbnail};
  }
  const response = await fetcher(url.href); if (!/text\/html|application\/xhtml/i.test(response.type)) return {title: url.hostname};
  const html = withoutNonMetadata(decodeHTML(response.bytes, response.type));
  // Collapse layout whitespace only in display text; og:image stays a URL.
  const title = collapse(meta(html, 'og:title')) || collapse(meta(html, 'twitter:title')) || collapse(entities(titleText(html).replace(/<[^>]*>/g, ''))) || url.hostname;
  // Take the first image the thumbnail fetch would not refuse outright, so an HTTP secure_url does not hide a valid og:image.
  let thumbnail = '';
  for (const name of ['og:image:secure_url', 'og:image', 'twitter:image']) {
    const value = meta(html, name); if (!value.trim()) continue;
    try { const image = new URL(value, response.url); metadataGuard(image); literalDestination(image); thumbnail = image.href; break; } catch {}
  }
  return {title: prefix(title, 500), thumbnail};
}
module.exports = {publicAddress, publicURL, boundedFetch, metadataGuard,metadataFetch,thumbnailFetch,linkMetadata};
