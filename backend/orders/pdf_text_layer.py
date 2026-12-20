"""Keep the PDF text layer readable for shaped Indic text.

fpdf2 2.9 shapes text with HarfBuzz and then maps each *glyph* back to the
characters of its HarfBuzz cluster.  Bengali reorders glyphs (the i-kar and
e-kar are drawn before their consonant) so several glyphs share one cluster.
fpdf2 assigns the cluster's characters to the first glyph and leaves the rest
with an empty unicode tuple; those glyphs get no ``ToUnicode`` entry, and PDF
extractors then fall back to the raw glyph code -- the source of the control
bytes ("\\x17", "\\x08", ...) and wrong letters that made copy/paste and
search on the live invoice unusable.

The visual shaping is correct; only the text layer is wrong.  This module
patches ``TTFFont.shape_text`` with the exact fpdf2 implementation plus one
change: a glyph that would carry no characters is mapped to U+200B
(ZERO WIDTH SPACE).  The glyph still draws normally, but every code in the
content stream now has a valid ToUnicode entry, so copying the invoice yields
the original Bangla (with invisible zero-width join markers) instead of
control characters.

The patch is deliberately narrow and idempotent.  Remove it once fpdf2 maps
empty clusters itself (https://github.com/py-pdf/fpdf2/issues).
"""
from bisect import bisect_left

from fpdf.fonts import TTFFont
from fpdf.fpdf import FPDF

_ZWSP = 0x200B
_APPLIED_FLAG = "_fabrything_text_layer_fix"
_BASE_FONT_ATTR = "_fabrything_base_font"

_ORIGINAL_RENDER_TEXT_LINE = FPDF._render_styled_text_line
_ORIGINAL_SET_FONT = FPDF.set_font


def _shape_text_with_text_layer(self, text, font_size_pt, text_shaping_params):
    if len(text) == 0:
        return []
    glyph_infos, glyph_positions = self.perform_harfbuzz_shaping(
        text, font_size_pt, text_shaping_params
    )
    text_info = []

    # Same cluster-gap handling as fpdf2: a ligature glyph covers every
    # character between its cluster and the next one.
    def get_cluster_from_text_index(cluster_list, index):
        pos = bisect_left(cluster_list, index)
        if pos == 0:
            return cluster_list[0]
        if pos == len(cluster_list) or cluster_list[pos] != index:
            return cluster_list[pos - 1]
        return cluster_list[pos]

    cluster_list = list(sorted(int(gi.cluster) for gi in glyph_infos))
    cluster_mapping = {}
    for i in range(len(text)):
        cl = get_cluster_from_text_index(cluster_list, i)
        cluster_mapping.setdefault(cl, []).append(i)

    for cluster_seq, gi in enumerate(glyph_infos):
        unicode = []
        if gi.cluster in cluster_mapping:
            unicode = [ord(text[i]) for i in cluster_mapping.pop(gi.cluster)]

        gname = self.ttfont.getGlyphName(gi.codepoint)
        gwidth = round(self.scale * self.ttfont["hmtx"].metrics[gname][0])
        glyph = self.subset.get_glyph(
            glyph=gi.codepoint,
            unicode=tuple(unicode) or (_ZWSP,),
            glyph_name=gname,
            glyph_width=gwidth,
        )
        if glyph is None:
            continue
        force_positioning = (
            gwidth != glyph_positions[cluster_seq].x_advance
            or glyph_positions[cluster_seq].x_offset != 0
            or glyph_positions[cluster_seq].y_offset != 0
            or glyph_positions[cluster_seq].y_advance != 0
        )
        text_info.append({
            "mapped_char": self.subset.pick_glyph(glyph),
            "x_advance": glyph_positions[cluster_seq].x_advance,
            "y_advance": glyph_positions[cluster_seq].y_advance,
            "x_offset": glyph_positions[cluster_seq].x_offset,
            "y_offset": glyph_positions[cluster_seq].y_offset,
            "force_positioning": force_positioning,
        })
    return text_info


def install_text_layer_fix():
    """Apply the patch once per process.  Safe to call at import time."""
    if getattr(TTFFont, _APPLIED_FLAG, False):
        return
    TTFFont.shape_text = _shape_text_with_text_layer
    setattr(TTFFont, _APPLIED_FLAG, True)


def _set_font_tracking_base(self, family=None, style="", size=0):
    """Remember the font the caller asked for, across fallback runs.

    fpdf2's fallback renderer replaces ``self.current_font`` with the *first
    fragment's* font when it starts a text object.  A line that begins with
    ASCII (\"Phone: ...\") therefore leaves the Latin fallback as the current
    font, and the next line is parsed against the fallback's cmap -- every
    Bengali character then looks \"missing\", is routed back to the fallback,
    and is drawn with the wrong glyphs.  The same drift also skips the
    leading ``Tf`` for the next text object, so it inherits a font from a
    previous ``q``/``Q`` block.  Keeping the caller's font separately and
    resetting the page-font flag after every rendered line makes each line
    emit its own font and keeps Unicode coverage checks on the real body
    family.  Remove once fpdf2 tracks those two states independently.
    """
    _ORIGINAL_SET_FONT(self, family, style, size)
    setattr(self, _BASE_FONT_ATTR, self.current_font)


def _render_text_line_with_clean_font_state(self, *args, **kwargs):
    base_font = getattr(self, _BASE_FONT_ATTR, None)
    if base_font is not None:
        # Start every text object from the caller's font and without the
        # stale "already set on page" shortcut: q/Q restores and the last
        # fragment of an earlier line both make that shortcut unsafe.
        self.current_font = base_font
        self.current_font_is_set_on_page = False
    try:
        return _ORIGINAL_RENDER_TEXT_LINE(self, *args, **kwargs)
    finally:
        if base_font is not None:
            self.current_font = base_font
            self.current_font_is_set_on_page = False


def install_fallback_font_guard():
    """Apply the fallback-state patch once per process."""
    if getattr(FPDF, "_fabrything_fallback_guard", False):
        return
    FPDF.set_font = _set_font_tracking_base
    FPDF._render_styled_text_line = _render_text_line_with_clean_font_state
    setattr(FPDF, "_fabrything_fallback_guard", True)

