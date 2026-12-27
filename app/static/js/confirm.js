// Asks "are you sure?" in the site's own style before a form is sent.
//
//   <form data-confirm="Leave this class?" data-confirm-text="What happens then."
//         data-confirm-yes="Leave class" data-confirm-no="Stay">
//
// Styles: .mk-ask in css/market.css.
(function () {
  var box = document.createElement("dialog");
  if (!box.showModal) return; // a very old browser sends the form without asking
  box.className = "mk-ask";
  box.setAttribute("aria-labelledby", "mk-ask-title");
  box.setAttribute("aria-describedby", "mk-ask-text");
  box.innerHTML =
    '<div class="mk-ask-card">' +
    '<h2 id="mk-ask-title"></h2><p id="mk-ask-text"></p>' +
    '<div class="mk-ask-buttons">' +
    '<button type="button" class="mk-btn" autofocus></button>' +
    '<button type="button" class="mk-btn mk-btn-go"></button>' +
    "</div></div>";
  document.body.appendChild(box);
  var no = box.querySelector(".mk-btn");
  var yes = box.querySelector(".mk-btn-go");
  var asking = null; // the form waiting for an answer, and the button that sent it
  var agreed = null;

  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form.dataset.confirm || form === agreed) return;
    e.preventDefault();
    asking = { form: form, button: e.submitter };
    box.querySelector("h2").textContent = form.dataset.confirm;
    var text = box.querySelector("p");
    text.textContent = form.dataset.confirmText || "";
    text.hidden = !text.textContent;
    yes.textContent = form.dataset.confirmYes || "Yes";
    no.textContent = form.dataset.confirmNo || "Cancel";
    box.showModal();
  });
  yes.addEventListener("click", function () {
    agreed = asking.form;
    box.close();
    agreed.requestSubmit(asking.button); // keeps the button's own name and value
    agreed = null;
  });
  no.addEventListener("click", function () { box.close(); });
  box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
})();
