// =========================================================
// 1. MATH FUNCTIONS: RGB <-> HSL Conversion
// =========================================================

function hslToRgb(h, s, l) {
    s /= 100;
    l /= 100;

    let c = (1 - Math.abs(2 * l - 1)) * s,
        x = c * (1 - Math.abs((h / 60) % 2 - 1)),
        m = l - c / 2,
        r = 0, g = 0, b = 0;

    if (h >= 0 && h < 60) {
        r = c; g = x; b = 0;
    } else if (h >= 60 && h < 120) {
        r = x; g = c; b = 0;
    } else if (h >= 120 && h < 180) {
        r = 0; g = c; b = x;
    } else if (h >= 180 && h < 240) {
        r = 0; g = x; b = c;
    } else if (h >= 240 && h < 300) {
        r = x; g = 0; b = c;
    } else if (h >= 300 && h < 360) {
        r = c; g = 0; b = x;
    }
    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);

    return [r, g, b];
}

function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0;
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}


// =========================================================
// 2. WCAG LUMINANCE AND CONTRAST FUNCTIONS
// =========================================================

function getLuminance(r, g, b) {
    const [R, G, B] = [r, g, b].map(v => v / 255);

    const srgbComponent = (C) => {
        if (C <= 0.03928) {
            return C / 12.92;
        } else {
            return Math.pow((C + 0.055) / 1.055, 2.4);
        }
    };

    const Rsrgb = srgbComponent(R);
    const Gsrgb = srgbComponent(G);
    const Bsrgb = srgbComponent(B);

    return (0.2126 * Rsrgb + 0.7152 * Gsrgb + 0.0722 * Bsrgb);
}

function getContrastRatio(lum1, lum2) {
    const L1 = Math.max(lum1, lum2);
    const L2 = Math.min(lum1, lum2);

    return (L1 + 0.05) / (L2 + 0.05);
}


// =========================================================
// 3. UI MANIPULATION AND COPY FUNCTIONALITY
// =========================================================

const fileInput = document.getElementById('image-upload');
const imagePreview = document.getElementById('image-preview');
const canvas = document.getElementById('color-canvas');
const ctx = canvas.getContext('2d');

/**
 * Copies text to the clipboard and shows a confirmation message.
 */
function copyToClipboard(element, colorCode) {
    navigator.clipboard.writeText(colorCode).then(() => {
        // Create or show the copy message
        let message = element.querySelector('.copy-message');
        if (!message) {
            message = document.createElement('div');
            message.className = 'copy-message';
            element.appendChild(message);
        }
        message.textContent = 'Copied! ' + colorCode;
        message.classList.add('show');
        
        // Hide message after a delay
        setTimeout(() => {
            message.classList.remove('show');
        }, 1500);
    }).catch(err => {
        console.error('Could not copy text: ', err);
    });
}

/**
 * Updates the HTML elements with colors, HSL values, and Contrast Ratios.
 */
function updateUI(seedColorHSL, darkColorHSL, lightColorHSL, accentColorHSL, darkCR, lightCR, accentCR) {
    const swatches = [
        { id: 'seed-color', hsl: seedColorHSL, cr: null, label: 'Base Color (50% L)' },
        { id: 'dark-text-color', hsl: darkColorHSL, cr: darkCR, label: 'AA Dark Text vs White' },
        { id: 'light-text-color', hsl: lightColorHSL, cr: lightCR, label: 'AA Light Text vs Black' },
        { id: 'accent-color', hsl: accentColorHSL, cr: accentCR, label: 'AA Accent Color vs White' }
    ];

    const formatCR = (cr) => {
        if (cr === null) return '';
        const ratio = cr.toFixed(2);
        const icon = cr >= 4.5 ? '✅ AA Pass' : '❌ Fail';
        const vsText = swatches.find(s => s.cr === cr)?.label.split(' vs ')[1];
        return `<br><span style="font-size: 12px;">${icon} (${ratio}:1) vs ${vsText}</span>`;
    }
    
    swatches.forEach(swatchData => {
        const element = document.getElementById(swatchData.id);
        if (element) {
            // Update InnerHTML with HSL and CR
            element.innerHTML = `${swatchData.label.split(' vs ')[0]}<br><strong>${swatchData.hsl}</strong>${formatCR(swatchData.cr)}`;
            element.style.backgroundColor = swatchData.hsl;
            
            // Set up copy functionality
            element.setAttribute('data-color-code', swatchData.hsl);
            element.onclick = () => copyToClipboard(element, swatchData.hsl);
        }
    });
}

// --- Event Listener: Starts the process when a file is chosen ---
fileInput.addEventListener('change', function() {
    const file = this.files[0];
    if (!file) return;

    imagePreview.style.display = 'block';
    
    const reader = new FileReader();
    reader.onload = function(e) {
        imagePreview.src = e.target.result;
        imagePreview.onload = function() {
            processImageForColor(imagePreview);
        };
    };
    reader.readAsDataURL(file);
});

// --- Image Processing: Gets the average color from the image ---
function processImageForColor(img) {
    const scale = 100; 
    canvas.width = scale;
    canvas.height = scale;
    
    ctx.drawImage(img, 0, 0, scale, scale);
    const imageData = ctx.getImageData(0, 0, scale, scale).data;
    
    let red = 0, green = 0, blue = 0, count = 0;

    for (let i = 0; i < imageData.length; i += 4) {
        red += imageData[i];
        green += imageData[i + 1];
        blue += imageData[i + 2];
        count++;
    }

    const avgR = Math.round(red / count);
    const avgG = Math.round(green / count);
    const avgB = Math.round(blue / count);
    
    const [SEED_HUE, SEED_SATURATION] = rgbToHsl(avgR, avgG, avgB);

    generatePalette(SEED_HUE, SEED_SATURATION);
}


// =========================================================
// 4. TONAL RAMP GENERATION
// =========================================================

/**
 * Generates a 7-step tonal ramp (shades of the color) and makes swatches clickable.
 */
function generateTonalRamp(SEED_HUE, SEED_SATURATION) {
    const lightnessSteps = [5, 20, 35, 50, 65, 80, 95];
    const rampContainer = document.getElementById('tonal-ramp-container');
    rampContainer.innerHTML = ''; 

    lightnessSteps.forEach(L => {
        const colorHSL = `hsl(${SEED_HUE}, ${SEED_SATURATION}%, ${L}%)`;
        
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.width = '100px'; 
        swatch.style.height = '60px';
        swatch.style.backgroundColor = colorHSL;
        
        const textColor = L < 60 ? 'white' : 'black';
        swatch.style.color = textColor;

        swatch.innerHTML = `L ${L}%<br><strong>${colorHSL}</strong>`;
        
        // Set up copy functionality
        swatch.setAttribute('data-color-code', colorHSL);
        swatch.onclick = () => copyToClipboard(swatch, colorHSL);

        rampContainer.appendChild(swatch);
    });
}


// =========================================================
// 5. CORE PALETTE GENERATION
// =========================================================

/**
 * Finds compliant Lightness values and prepares data for the UI.
 */
function generatePalette(SEED_HUE, SEED_SATURATION) {
    const L_WHITE = getLuminance(255, 255, 255);
    const L_BLACK = getLuminance(0, 0, 0);
    const TARGET_CR_AA = 4.5;

    let finalDarkL = 0;
    let finalDarkCR = 0; 

    // 1. Find Dark Color (compliant vs. White)
    for (let L = 5; L <= 95; L += 1) { 
        const [r, g, b] = hslToRgb(SEED_HUE, SEED_SATURATION, L);
        const currentLum = getLuminance(r, g, b);
        const contrast = getContrastRatio(currentLum, L_WHITE);
        if (contrast >= TARGET_CR_AA) {
            finalDarkL = L;
            finalDarkCR = contrast; 
            break; 
        }
    }

    let finalLightL = 0;
    let finalLightCR = 0; 

    // 2. Find Light Color (compliant vs. Black)
    for (let L = 95; L >= 5; L -= 1) { 
        const [r, g, b] = hslToRgb(SEED_HUE, SEED_SATURATION, L);
        const currentLum = getLuminance(r, g, b);
        const contrast = getContrastRatio(currentLum, L_BLACK);
        if (contrast >= TARGET_CR_AA) {
            finalLightL = L;
            finalLightCR = contrast; 
            break; 
        }
    }
    
    // 3. Find Complementary Accent Color (compliant vs. White)
    const COMPLEMENTARY_HUE = (SEED_HUE + 180) % 360; 
    let finalAccentL = 0;
    let finalAccentCR = 0; 

    for (let L = 40; L <= 75; L += 1) { 
        const [r, g, b] = hslToRgb(COMPLEMENTARY_HUE, SEED_SATURATION, L);
        const currentLum = getLuminance(r, g, b);
        const contrast = getContrastRatio(currentLum, L_WHITE); 

        if (contrast >= TARGET_CR_AA) { 
            finalAccentL = L;
            finalAccentCR = contrast; 
            break; 
        }
    }
    
    // 4. Create the final HSL strings
    const seedColorHSL = `hsl(${SEED_HUE}, ${SEED_SATURATION}%, 50%)`;
    const darkColorHSL = `hsl(${SEED_HUE}, ${SEED_SATURATION}%, ${finalDarkL}%)`;
    const lightColorHSL = `hsl(${SEED_HUE}, ${SEED_SATURATION}%, ${finalLightL}%)`;
    const accentColorHSL = `hsl(${COMPLEMENTARY_HUE}, ${SEED_SATURATION}%, ${finalAccentL}%)`;

    // CALL TONAL RAMP FUNCTION
    generateTonalRamp(SEED_HUE, SEED_SATURATION); 

    // 5. Update the Display
    updateUI(
        seedColorHSL, darkColorHSL, lightColorHSL, accentColorHSL, 
        finalDarkCR, finalLightCR, finalAccentCR
    );
}