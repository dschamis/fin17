# Fin17 — Financial Calculator (Web, PWA & Android)

**Fin17** is an independent, clean-room financial calculator built from scratch (no firmware ROM required) for Web, Android PWA, and native Android APK via Capacitor.

> *Disclaimer: Fin17 is an independent software project inspired by classic menu-driven RPN/algebraic financial calculators. It is not affiliated with, sponsored by, or endorsed by HP Inc.*

## Features
- **ALG & RPN Entry Modes:** Full Algebraic chain calculations with parentheses and classic 4-level RPN stack (`X`, `Y`, `Z`, `T`), `LAST X`, `R↓`, `R↑`, `x≷y`, and 10 storage registers (`0–9`) with register arithmetic (`STO + − × ÷ ^`).
- **12-Digit Decimal Precision:** Built on `decimal.js` with `DSP` (`FIX 0–11`, `ALL`, `.`/`,` radix), `■ SHOW` full-precision hold, `■ RND`, `■ MATH` (`LOG`, `10^X`, `LN`, `EXP`, `N!`, `PI`), `■ MODES`, `■ MEM`, and Continuous Memory (`localStorage`).
- **All 6 Financial & Utility Menus:**
  1. **FIN:** `TVM` (`N` with `■ N` shortcut, `I%YR`, `PV`, `PMT`, `FV`, `P/YR`, `BEG`/`END`, `AMRT` amortization schedule & `TABLE`), `ICNV` (`PER`/`CONT`), `CFLO` (named cash-flow lists, grouped `#TIMES`, `TOTAL`, `IRR%` with guesses, `NPV`, `NUS`, `NFV`), `BOND` (`30/360` & `A/A`, `SEMI` & `ANN`, SIA end-of-month rules, `PRICE`, `YLD%`, `ACCRU`), `DEPRC` (`SL`, `SOYD`, `DB`, `ACRS`, `RDV`).
  2. **BUS:** `%CHG`, `%TOTL`, `MU%C`, `MU%P` with shared `COST` & `PRICE`.
  3. **SUM:** Multiple named lists, running total, 1-var stats (`TOTAL`, `MEAN`, `MEDN`, `STDEV`, `RANG`, `MIN`, `MAX`, `SORT`), 2-var `FRCST` (`LIN`, `LOG`, `EXP`, `PWR`, `CORR`, `M`, `B`, `W.MN`, `G.SD`, `SIZE`, `ΣX`, `ΣY`, `ΣX2`, `ΣY2`, `ΣXY`).
  4. **TIME:** Clock/calendar (`12/24`, `M/D`, `ADJST`), `APPT`, `CALC` date arithmetic (`1582–9999`, `DAYS`, `360D`, `365D`, `TODAY`).
  5. **SOLVE:** Complete Equation Solver with algebraic isolation + iterative root-finder (1- or 2-guess), 40+ built-in Solver functions (`IF`, `AND`/`OR`/`XOR`/`NOT`, `Σ`, `S`, `L`, `G`, `SPPV`/`SPFV`/`USPV`/`USFV`, `FLOW`/`#T`/`ITEM`/`SIZEC`/`SIZES`, `DATE`/`DDAYS`, `HMS`/`HRS`, etc.), and a mobile/desktop **Equation Solver Studio** with built-in formula presets.
  6. **CURRX:** 34 modern ISO 4217 currencies + 2 custom manual slots (`CURR1`/`CURR2`), optional **Live Exchange Rates** toggle (with offline caching and manual override), and 6 `C.STO`/`C.RCL` preset slots.
- **Smart Mobile Helpers:** Virtual Paper Tape (`PRT`, `■ PRINTER`, `TRACE`, `AMRT TABLE`), tactile key clicks, piezo error tone, Android vibration haptics, optional live stack strip, and desktop keyboard shortcuts.

## Quick Start
```bash
npm install
npm run dev
```

## Run Verification Tests
```bash
npm test
```

## Build Native Android APK
```bash
npm run android:sync
cd android && ./gradlew assembleDebug
```
