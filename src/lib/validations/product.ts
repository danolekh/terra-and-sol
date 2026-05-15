import { z } from "zod";

const pdpSearchSchema = z.record(z.string(), z.string());

export { pdpSearchSchema }