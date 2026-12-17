import { $, load, reveal } from "../util.js";
import { initFooter } from "../footer.js";
import { contactInfoHtml, initBrief } from "../contact.js";

const site = await load("site");

initFooter(site);
$("#contact-info").innerHTML = contactInfoHtml(site);
initBrief(site);

reveal(document.querySelectorAll(".section__head, .contact"));
