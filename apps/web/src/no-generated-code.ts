import { z } from "zod";

// Zod is faster when it may write code as it runs, but the shared page doesn't allow any script to do that.
z.config({ jitless: true });
