'use strict';

// Pure logica voor warm water (DHW), los van Homey testbaar.
//
// DhwStorageTemperature is de gemeten temperatuur in het voorraadvat. Een
// toestel zonder vat of zonder voeler geeft daar zijn eigen maximum terug als
// "geen waarde" (zelfde afspraak als in fustom/python-ariston-api). DhwTemp is
// de gewenste temperatuur; grenzen en stap staan per toestel in het item zelf.

const { findItem } = require('./aristonClient');

function usable(item) {
  return Boolean(item) && item.error !== true && item.invalid !== true
    && typeof item.value === 'number' && Number.isFinite(item.value);
}

// Gemeten temperatuur van het warme water, of null als het toestel die niet heeft.
function dhwTemperatureFromData(data) {
  const item = findItem(data, 'DhwStorageTemperature');
  if (!usable(item) || item.value === item.max) return null;
  return item.value;
}

// Gewenste temperatuur met de grenzen van dit toestel, of null als die ontbreekt.
// Zonder bruikbare grenzen is hij alleen te lezen.
function dhwTargetFromData(data) {
  const item = findItem(data, 'DhwTemp');
  if (!usable(item)) return null;
  const hasRange = Number.isFinite(item.min) && Number.isFinite(item.max) && item.max > item.min;
  return {
    value: item.value,
    min: hasRange ? item.min : null,
    max: hasRange ? item.max : null,
    step: Number.isFinite(item.step) && item.step > 0 ? item.step : 1,
    writable: hasRange && item.readOnly !== true,
  };
}

// De waarde om te schrijven. Gooit een fout als dat niet kan, zodat er nooit
// een temperatuur naar de cloud gaat buiten de grenzen van het toestel zelf.
function dhwTargetValue(data, value) {
  const target = dhwTargetFromData(data);
  if (!target) {
    throw new Error(
      'De warmwatertemperatuur is nog niet bekend, probeer het na de volgende verversing opnieuw.',
    );
  }
  if (!target.writable) {
    throw new Error('Dit toestel laat de warmwatertemperatuur niet instellen.');
  }
  const wanted = Number(value);
  if (!Number.isFinite(wanted)) throw new Error(`Ongeldige warmwatertemperatuur: ${value}`);
  if (wanted < target.min || wanted > target.max) {
    throw new Error(`De warmwatertemperatuur moet tussen ${target.min} en ${target.max} °C liggen.`);
  }
  // Op de stap van het toestel, geteld vanaf zijn minimum.
  const steps = Math.round((wanted - target.min) / target.step);
  return Math.round((target.min + steps * target.step) * 100) / 100;
}

// Run listener van de conditie ariston_dhw_temperature_below.
function dhwBelow(current, threshold) {
  if (current === null || current === undefined) return false;
  return Number(current) < Number(threshold);
}

module.exports = {
  dhwBelow,
  dhwTargetFromData,
  dhwTargetValue,
  dhwTemperatureFromData,
};
