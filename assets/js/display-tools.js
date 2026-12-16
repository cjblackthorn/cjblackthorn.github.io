(function () {
  var largeTextButton = document.querySelector('[data-large-text-toggle]');
  var highContrastButton = document.querySelector('[data-high-contrast-toggle]');
  var readButton = document.querySelector('[data-read-page]');
  var stopReadingButton = document.querySelector('[data-stop-reading]');

  function getPreference(key) {
    try {
      return window.localStorage.getItem(key) === 'true';
    } catch (error) {
      return false;
    }
  }

  function setPreference(key, value) {
    try {
      window.localStorage.setItem(key, value ? 'true' : 'false');
    } catch (error) {
      // Preferences may be unavailable in private browsing or restricted browsers.
    }
  }

  function applyPreference(className, button, enabled) {
    document.body.classList.toggle(className, enabled);
    if (button) {
      button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
  }

  var largeTextEnabled = getPreference('blackthorn-large-text');
  var highContrastEnabled = getPreference('blackthorn-high-contrast');

  applyPreference('large-text', largeTextButton, largeTextEnabled);
  applyPreference('high-contrast', highContrastButton, highContrastEnabled);

  if (largeTextButton) {
    largeTextButton.addEventListener('click', function () {
      largeTextEnabled = !largeTextEnabled;
      setPreference('blackthorn-large-text', largeTextEnabled);
      applyPreference('large-text', largeTextButton, largeTextEnabled);
    });
  }

  if (highContrastButton) {
    highContrastButton.addEventListener('click', function () {
      highContrastEnabled = !highContrastEnabled;
      setPreference('blackthorn-high-contrast', highContrastEnabled);
      applyPreference('high-contrast', highContrastButton, highContrastEnabled);
    });
  }

  function getReadableText() {
    var content = document.querySelector('.post-content') || document.querySelector('#main-content');
    return content ? content.innerText.replace(/\s+/g, ' ').trim() : '';
  }

  if (readButton && 'speechSynthesis' in window) {
    readButton.addEventListener('click', function () {
      var text = getReadableText();
      if (!text) {
        return;
      }

      window.speechSynthesis.cancel();

      var utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
    });
  } else if (readButton) {
    readButton.hidden = true;
  }

  if (stopReadingButton && 'speechSynthesis' in window) {
    stopReadingButton.addEventListener('click', function () {
      window.speechSynthesis.cancel();
    });
  } else if (stopReadingButton) {
    stopReadingButton.hidden = true;
  }
})();
