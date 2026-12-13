// BeatPartName (contract v1.1): wat de server als instrument kent.
export const INSTRUMENT_LABELS = {
  drums: 'Drums', bass: 'Bas', piano: 'Piano', organ: 'Orgel', guitar: 'Gitaar',
}

export function instrumentLabel(value) {
  return INSTRUMENT_LABELS[value] || value
}
