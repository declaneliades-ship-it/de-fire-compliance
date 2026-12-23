// --- Lead source: remember how this visit arrived, so enquiries record it ---
(function () {
    var KEY = 'de_lead_source';
    function classify(p, ref) {
        if (p.gclid || p.gbraid || p.wbraid || /cpc|ppc|paid/i.test(p.utm_medium || '')) return 'Google Ads';
        if (p.utm_source) return 'Campaign: ' + p.utm_source;
        if (!ref) return 'Direct';
        if (/(^|\.)google\./i.test(ref)) return 'Google search';
        if (/(^|\.)(bing|duckduckgo|yahoo|ecosia)\./i.test(ref)) return 'Other search';
        if (/(^|\.)(linkedin|facebook|instagram|x|twitter)\./i.test(ref)) return 'Social: ' + ref;
        return 'Referral: ' + ref;
    }
    try {
        var params = new URLSearchParams(window.location.search);
        var p = {};
        ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term'].forEach(function (k) {
            if (params.get(k)) p[k] = params.get(k).slice(0, 200);
        });
        var ref = '';
        if (document.referrer) {
            var host = new URL(document.referrer).hostname.replace(/^www\./, '');
            if (host !== window.location.hostname.replace(/^www\./, '')) ref = host;
        }
        var existing = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        // Keep the first arrival of the visit, unless a new ad click or campaign arrives
        if (!existing || Object.keys(p).length) {
            sessionStorage.setItem(KEY, JSON.stringify({
                channel: classify(p, ref),
                landing_page: window.location.pathname,
                referrer: ref,
                campaign: p.utm_campaign || '',
                term: p.utm_term || '',
                gclid: p.gclid || p.gbraid || p.wbraid || ''
            }));
        }
    } catch (e) { /* storage blocked: enquiries still send without a source */ }
    window.deLeadSource = function () {
        try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
    };
})();

/* ===================================
   DE Fire Compliance — Main JS
   =================================== */

document.addEventListener('DOMContentLoaded', function () {

    // --- Navbar scroll effect ---
    var navbar = document.getElementById('navbar');

    function handleScroll() {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    // --- Mobile nav toggle ---
    var navToggle = document.getElementById('navToggle');
    var navLinks = document.getElementById('navLinks');

    // Create overlay element for mobile menu
    var navOverlay = document.createElement('div');
    navOverlay.className = 'nav-overlay';
    document.body.appendChild(navOverlay);

    function closeMenu() {
        navLinks.classList.remove('active');
        navOverlay.classList.remove('active');
    }

    function openMenu() {
        navLinks.classList.add('active');
        navOverlay.classList.add('active');
    }

    if (navToggle && navLinks) {
        navToggle.addEventListener('click', function (e) {
            e.stopPropagation();
            if (navLinks.classList.contains('active')) {
                closeMenu();
            } else {
                openMenu();
            }
        });

        navLinks.addEventListener('click', function (e) {
            e.stopPropagation();
        });

        navLinks.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () {
                closeMenu();
            });
        });

        navOverlay.addEventListener('click', function () {
            closeMenu();
        });

        document.addEventListener('click', function () {
            closeMenu();
        });
    }

    // --- FAQ accordion ---
    var faqItems = document.querySelectorAll('.faq-item');

    faqItems.forEach(function (item) {
        var question = item.querySelector('.faq-question');

        question.addEventListener('click', function () {
            var isActive = item.classList.contains('active');

            faqItems.forEach(function (other) {
                other.classList.remove('active');
                other.querySelector('.faq-question').setAttribute('aria-expanded', 'false');
            });

            if (!isActive) {
                item.classList.add('active');
                question.setAttribute('aria-expanded', 'true');
            }
        });
    });

    // --- Smooth scroll ---
    document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
        anchor.addEventListener('click', function (e) {
            var targetId = this.getAttribute('href');
            if (targetId === '#') return;

            var target = document.querySelector(targetId);
            if (target) {
                e.preventDefault();
                var navHeight = navbar.offsetHeight;
                var targetPos = target.getBoundingClientRect().top + window.pageYOffset - navHeight - 20;

                window.scrollTo({
                    top: targetPos,
                    behavior: 'smooth'
                });
            }
        });
    });

    // --- Scroll fade-in animations ---
    var fadeElements = document.querySelectorAll(
        '.service-card, .sector-card, .process-step, .faq-item, .offer-card'
    );

    fadeElements.forEach(function (el) {
        el.classList.add('fade-in');
    });

    function checkFadeIn() {
        var windowHeight = window.innerHeight;
        fadeElements.forEach(function (el) {
            var rect = el.getBoundingClientRect();
            if (rect.top < windowHeight * 0.9) {
                el.classList.add('visible');
            }
        });
    }

    window.addEventListener('scroll', checkFadeIn, { passive: true });
    checkFadeIn();

    // --- Mobile quote bar: hide while the enquiry form is on screen ---
    var quoteBar = document.querySelector('.mobile-quote-bar');
    var contactSection = document.getElementById('contact');
    if (quoteBar && contactSection && 'IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            quoteBar.classList.toggle('is-hidden', entries[0].isIntersecting);
        }, { threshold: 0.05 }).observe(contactSection);
    }

    // --- Contact form handling ---
    var contactForm = document.getElementById('contactForm');

    function trackGaEvent(eventName, params) {
        if (typeof window.gtag === 'function') {
            window.gtag('event', eventName, params || {});
        }
    }

    if (contactForm) {
        var formError = document.createElement('div');
        formError.className = 'form-error';
        contactForm.prepend(formError);

        contactForm.addEventListener('submit', function (e) {
            e.preventDefault();

            var formData = new FormData(contactForm);
            var submitBtn = contactForm.querySelector('.btn-submit');

            var name = (formData.get('name') || '').trim();
            var email = (formData.get('email') || '').trim();
            var phone = (formData.get('phone') || '').trim();

            // Validation
            formError.style.display = 'none';

            if (!name || !email || (contactForm.elements.phone && contactForm.elements.phone.required && !phone)) {
                formError.textContent = 'Please fill in all required fields.';
                formError.style.display = 'block';
                return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                formError.textContent = 'Please enter a valid email address.';
                formError.style.display = 'block';
                return;
            }

            submitBtn.textContent = 'Sending...';
            submitBtn.disabled = true;

            var payload = {
                name: name,
                email: email,
                phone: phone,
                organisation: (formData.get('organisation') || '').trim(),
                sector: formData.get('sector') || '',
                doors: (formData.get('doors') || '').trim(),
                postcode: (formData.get('postcode') || '').trim(),
                service: formData.get('service') || '',
                message: (formData.get('message') || '').trim(),
                source: window.location.pathname,
                attribution: window.deLeadSource ? window.deLeadSource() : null
            };

            fetch('/api/enquiry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            .then(function (res) {
                if (!res.ok) throw new Error('Server error');
                return res.json();
            })
            .then(function () {
                trackGaEvent('enquiry_submit', {
                    source_page: window.location.pathname,
                    service_type: payload.service || 'general-enquiry'
                });
                trackGaEvent('generate_lead', {
                    lead_type: 'enquiry',
                    lead_sector: payload.sector || 'not-specified',
                    source_page: window.location.pathname
                });

                contactForm.innerHTML =
                    '<div class="form-success">' +
                    '<h3>Enquiry Received</h3>' +
                    '<p>Thanks for getting in touch. We\'ll review your requirements and respond within 24 hours with a no-obligation quote.</p>' +
                    '</div>';
                contactForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            })
            .catch(function () {
                submitBtn.textContent = 'Send Enquiry';
                submitBtn.disabled = false;
                formError.textContent = 'Something went wrong. Please try again or leave a message for a call-back.';
                formError.style.display = 'block';
            });
        });
    }

});
