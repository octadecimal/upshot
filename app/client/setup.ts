import { z } from "zod";

// Runs before any schema exists. Zod otherwise tries to compile code, which the content policy blocks and reports.
z.config({ jitless: true });
