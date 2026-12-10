import { loadDemo } from "../lib/analyze";

const ids = await loadDemo();
console.log("Démo prête :", ids);
console.log("Ouvre http://127.0.0.1:3000 puis clique sur « Voir une démo ».");
process.exit(0);
