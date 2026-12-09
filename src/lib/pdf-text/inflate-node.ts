import { constants, inflateRawSync, inflateSync } from "node:zlib";
import type { Inflate } from "./document";

/** zlib di Node; tollera stream troncati o con byte in coda */
export const inflateNode: Inflate = async (data) => {
  const options = { finishFlush: constants.Z_SYNC_FLUSH };
  try {
    return inflateSync(data, options);
  } catch {
    try {
      return inflateRawSync(data, options);
    } catch {
      return null;
    }
  }
};
