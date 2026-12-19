  var GREF = [
    { group: "Motion", items: [
      ["G0 X.. Y..", "Rapid move at maximum speed. Chromahatch uses it for travel with the pen up. In GRBL laser mode the laser PWM, and so your pen servo, is off during G0.", !0],
      ["G1 X.. Y.. F..", "Straight move at feed rate F (mm/min). Chromahatch draws every line with it.", !0],
      ["G2 / G3 X.. Y.. I.. J..", "Clockwise / counter-clockwise arc, centre given by I and J relative to the start point."],
      ["G4 P..", "Pause for P seconds (GRBL). Useful after pen down so the pen touches before moving.", !0],
      ["G28", "Go to the stored home position (set with G28.1). Not the same as homing with $H."]
    ] },
    { group: "Units and coordinates", items: [
      ["G21", "Units are millimetres.", !0],
      ["G20", "Units are inches."],
      ["G90", "Absolute coordinates: X/Y are positions from the origin.", !0],
      ["G91", "Relative coordinates: X/Y are distances from the current position."],
      ["G92 X0 Y0", "Declare the current position to be X0 Y0 (temporary origin). Handy for re-zeroing on a registration mark."],
      ["G10 L20 P1 X0 Y0", "Set work origin G54 so that the current position becomes X0 Y0; survives reset, unlike G92."],
      ["G53 G0 X.. Y..", "Move in machine coordinates for this line only, ignoring the work origin."],
      ["G54 \u2026 G59", "Select one of six stored work origins."]
    ] },
    { group: "Spindle / laser / pen", items: [
      ["M3 S..", "Laser or spindle on at power S. On your plotter this is pen down (the Arduino reads the PWM).", !0],
      ["M4 S..", "Laser on in dynamic mode: power follows speed. Avoid for a servo pen: the PWM changes during acceleration."],
      ["M5", "Laser or spindle off. On your plotter this is pen up.", !0],
      ["S..", "Set power without changing on/off state. Range is set by $30 (often 1000)."]
    ] },
    { group: "Program flow", items: [
      ["M0", "Pause until you press resume (cycle start or ~). Good for a pen change inside one file."],
      ["M2 / M30", "End of program."],
      ["M8 / M9", "Air assist or coolant on / off."]
    ] },
    { group: "GRBL commands (type these in the console)", items: [
      ["$H", "Run the homing cycle. Needs homing enabled ($22=1)."],
      ["$X", "Unlock after an alarm without homing."],
      ["$$", "List all GRBL settings."],
      ["$32=1", "Laser mode on: PWM off during G0 and while stopped. 0 = spindle mode."],
      ["$J=G91 X10 F1000", "Jog 10 mm in X at 1000 mm/min; cancellable."],
      ["?", "Report status and position."],
      ["!  /  ~", "Feed hold (pause) / resume."],
      ["Ctrl+X", "Soft reset."]
    ] }
  ];
