"use strict";
// Passenger CommonJS entry. Set configuration in the host's environment variables.
import("./server.js")
  .then(({ startServer }) => startServer())
  .catch(() => {
    console.error("Roamframe startup failed. Check configuration.");
    process.exitCode = 1;
  });
