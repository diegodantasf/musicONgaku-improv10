\version "2.24.4"

#(set-global-staff-size 19)

\paper {
  #(set-paper-size "a4")
  top-margin = 16\mm
  bottom-margin = 16\mm
  left-margin = 16\mm
  right-margin = 16\mm

  % Clean running header on page 2 (consistent left title, right page number)
  print-page-number = ##t
  print-first-page-number = ##f
  oddHeaderMarkup = \markup \fill-line {
    \unless \on-first-page \small \italic "musicONgaku_improv10"
    \unless \on-first-page \small \fromproperty #'page:page-number-string
  }
  evenHeaderMarkup = \markup \fill-line {
    \unless \on-first-page \small \italic "musicONgaku_improv10"
    \unless \on-first-page \small \fromproperty #'page:page-number-string
  }
  oddFooterMarkup = ##f
  evenFooterMarkup = ##f

  % Balanced vertical spacing across both pages
  top-system-spacing = #'((basic-distance . 13) (minimum-distance . 9) (padding . 4))
  markup-system-spacing = #'((basic-distance . 15) (minimum-distance . 11) (padding . 4))
  system-system-spacing = #'((basic-distance . 16) (minimum-distance . 12) (padding . 4) (stretchability . 60))
  ragged-last-bottom = ##f
  ragged-bottom = ##f
}

\header {
  title = \markup \fontsize #3.5 \bold "musicONgaku_improv10"
  subtitle = \markup \fontsize #0.5 \italic "for Piano Solo"
  tagline = ##f
}

% Custom clean chord typography: Fmaj9 and C/E
chExceptionMusic = {
  <c e g b d'>1-\markup { \raise #0.42 \fontsize #-2 "maj9" }
}
chExceptions = #(append
  (sequential-music-to-chord-exceptions chExceptionMusic #t)
  ignatzekExceptions)

% Inline dynamic + expression markup on uniform baseline
ppDolce = #(make-dynamic-script #{
  \markup { \dynamic pp \hspace #0.45 \normal-text \italic "dolce" }
#})

% Reusable 1-bar accompaniment figures (3/4 time, standard beat-grouped beaming)
lhF = { f8[ a8] e'8[ c'8] g'4 }
lhC = { e8[ g8] e'8[ c'8] g'4 }

global = {
  \key c \major
  \time 3/4
  \override Score.MetronomeMark.padding = #3.2
  \tempo \markup {
    \concat {
      \italic \normal-text "Andante espressivo "
      "(" \smaller \general-align #Y #DOWN \note {4} #1 " = 102)"
    }
  }
  % Musical 4-bar hypermeter line breaks + clean page turn after m.16
  s2.*4 \break
  s2.*4 \break
  s2.*4 \break
  s2.*4 \pageBreak
  s2.*4 \break
  s2.*4 \break
  s2.*4 \break
  s2.*4 \break
  s2.*4 \break
  s2.*4 \bar "|."
}

harmonies = \chordmode {
  \set chordChanges = ##t
  \set chordNameExceptions = #chExceptions
  % Intro (m.1-8)
  f2.:maj9 s2. c2./e s2.
  f2.:maj9 s2. c2./e s2.
  % Theme 1 (m.9-16)
  f2.:maj9 s2. c2./e s2.
  f2.:maj9 s2. c2./e s2.
  % Theme 2 (m.17-24)
  f2.:maj9 s2. c2./e s2.
  f2.:maj9 s2. c2./e s2.
  % Outro (m.25-40)
  f2.:maj9 s2. c2./e s2.
  f2.:maj9 s2. c2./e s2.
  f2.:maj9 s2. c2./e s2.
  f2.:maj9 s2. c2./e s2.
}

rightHand = {
  \clef treble
  % Intro (m.1-8)
  R2.*8

  % Theme 1 (m.9-16)
  d''4( e''4. b'8 |
  a'2) g''4( |
  e''2~ e''8[ d''32 e'' d''16] |
  b'2~ b'8 g'8) |
  a'4( c''4. g''8 |
  e''2) a''4( |
  g''2. |
  e''2.) |

  % Theme 2 (m.17-24)
  d''4( e''4. b'8 |
  a'2) g''4( |
  e''2~ e''8[ d''32 e'' d''16] |
  b'2~ b'8 g'8) |
  a'4( c''4. g''8 |
  e''2) a''4( |
  g''2. |
  b''2.) |

  % Outro (m.25-40)
  R2.*14
  \override TextSpanner.bound-details.left.text = \markup \italic "rit. "
  \override TextSpanner.style = #'dashed-line
  \override TextSpanner.dash-period = #1.5
  \override TextSpanner.padding = #2.0
  << R2. { s2.\startTextSpan } >> |
  << R2. { s2 s4\stopTextSpan } >>
}

leftHand = {
  \clef bass
  % Intro (m.1-8)
  \lhF | \lhF | \lhC | \lhC |
  \lhF | \lhF | \lhC | \lhC |

  % Theme 1 (m.9-16)
  \lhF | \lhF | \lhC | \lhC |
  \lhF | \lhF | \lhC | \lhC |

  % Theme 2 (m.17-24)
  \lhF | \lhF | \lhC | \lhC |
  \lhF | \lhF | \lhC | \lhC |

  % Outro (m.25-40)
  \lhF | \lhF | \lhC | \lhC |
  \lhF | \lhF | \lhC | \lhC |
  \lhF | \lhF | \lhC | \lhC |
  \lhF | \lhF | \lhC |
  e8[ g8] e'8[ c'8] r4 |
}

dynamics = {
  % Intro (m.1-8)
  s2.\ppDolce | s2.*7 |

  % Theme 1 (m.9-16)
  s2.^\markup \italic "espressivo" | s2.*7 |

  % Theme 2 (m.17-24)
  s2.\p | s2.*2 |
  s4 s2\< |
  s2.\mp | s2. |
  s2.\pp | s2. |

  % Outro (m.25-40)
  s2.*5 |
  s2.\< | s2. |
  s2.\mp | s2. |
  s2.\> | s2. |
  s2.\pp | s2.*2 |
  s2.\> |
  s2 s4\! |
}

pedal = {
  \set Dynamics.pedalSustainStyle = #'bracket
  % Clear 1-bar sustain pedal pattern across System 1 (m.1-4), ending cleanly at barline
  s2.\sustainOn |
  s2.\sustainOff\sustainOn |
  s2.\sustainOff\sustainOn |
  s2\sustainOff\sustainOn s8. s16\sustainOff |
  s2.^\markup \italic "con pedale, simile" |
  s2.*35 |
}

\score {
  <<
    \new ChordNames \with {
      \override ChordName.font-name = #"Segoe UI"
      \override ChordName.font-size = #-0.5
      \override ChordName.color = #(rgb-color 0.22 0.22 0.22)
      \override VerticalAxisGroup.nonstaff-relatedstaff-spacing = #'((basic-distance . 6.0) (padding . 1.6))
    } {
      \harmonies
    }
    \new PianoStaff \with {
      \override StaffGrouper.staff-staff-spacing = #'((basic-distance . 13.0) (minimum-distance . 11.5) (padding . 2.5) (stretchability . 2))
    } <<
      \new Staff = "up" <<
        \global
        \rightHand
      >>
      \new Dynamics = "dynamics" \with {
        \override VerticalAxisGroup.staff-affinity = #CENTER
        \override VerticalAxisGroup.nonstaff-relatedstaff-spacing = #'((basic-distance . 5.5) (padding . 0.8))
      } {
        \dynamics
      }
      \new Staff = "down" <<
        \global
        \leftHand
      >>
      \new Dynamics = "pedal" \with {
        \override VerticalAxisGroup.staff-affinity = #UP
        \override VerticalAxisGroup.nonstaff-relatedstaff-spacing = #'((basic-distance . 5.5) (padding . 1.0))
      } {
        \pedal
      }
    >>
  >>
  \layout {
    indent = 0\mm
    \context {
      \Score
      \override BarNumber.font-size = #-1.5
      \override BarNumber.color = #(rgb-color 0.35 0.35 0.35)
      \override BarNumber.padding = #1.5
      \override SpacingSpanner.base-shortest-duration = #(ly:make-moment 1/16)
    }
    \context {
      \Staff
      \override DynamicLineSpanner.staff-padding = #2.0
    }
  }
}
