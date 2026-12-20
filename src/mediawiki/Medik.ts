/* All JavaScript here will be loaded for users of the Medik skin */
"use strict";

/**
 * When a page is loaded with an anchor hash (e.g. #anchor), the page may not
 * necessarily finished loading all the <head> styles & assets before it
 * calculates the scroll position to the relevant anchor target.
 * This causes an issue when padding & margin styling are applied *after*
 * the page has scrolled to the anchor target, causing the target to scroll
 * downwards.
 * Hence, we make the webpage scroll to the target after styling has been applied.
 **/
$(() => {
  if (!window.location.hash) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const el = document.getElementById(decodeURI(window.location.hash.slice(1)));
      //! Hack: Give a short enough time for CSS to be applied and layout to be repainted
      if (el)
        setTimeout(() => {
          DEBUG && console.log("Scrolling into view...");
          el.scrollIntoView({ behavior: "instant" });
        }, 300);
    });
  });
});

/* Configure collapsible sidebar menu */
$("#site-navigation > .mw-portlet > .mw-portlet-body").addClass("collapse");
$(
  "#site-navigation > #p-navigation > .mw-portlet-body, #site-navigation > #p-special-pages > .mw-portlet-body",
).addClass("show");
$("#site-navigation > .mw-portlet[id^='p-^'] > a.nav-link").text(function () {
  return $(this).text().replace(/^\^/, "");
});
$("#site-navigation > .mw-portlet[id^='p-^'] > .mw-portlet-body").addClass("show");
$("#site-navigation > .mw-portlet > a.nav-link").append($("<div>", { class: "menu-btn" }));
$("#site-navigation > .mw-portlet > a.nav-link").on("click", function (event) {
  $(this).next().toggleClass("show");
  event.preventDefault();
  event.stopPropagation();
});

/* On mobile: automatically scroll the page up if the hamburger menu on the persistent navbar is clicked */
$("#p-logo .mw-hamb").on("click", function () {
  document.body.scrollTop = 0;
  document.documentElement.scrollTop = 0;
});

/* Adjust the left position of the dropdown menus on the top action bar */
function _onWidthChange() {
  $(".d-flex.flex-row > .dropdown").each(function () {
    //@ts-ignore
    const isOnLeftSide = $(this).position().left + $(this).width() < 165;
    $(this)
      .find(".dropdown-menu")
      .removeClass(`dropdown-menu-${isOnLeftSide ? "end" : "start"}`)
      .addClass(`dropdown-menu-${isOnLeftSide ? "start" : "end"}`);
  });
}
$(_onWidthChange);
$(window).on("resize", _onWidthChange);