import { serving } from "../../files";
import { IOS_DIR } from "../../ios";

// what the Phigros++ page patches the game's ipa with, kept by the worker (server/ios.ts)
export default serving(IOS_DIR);
