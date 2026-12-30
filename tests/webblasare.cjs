// Startar webbläsaren för testerna. PW_KANAL=chrome används på GitHub.
// @krav KRAV-005
const { chromium } = require("playwright");
module.exports = { starta: () => chromium.launch({ channel: process.env.PW_KANAL }) };
