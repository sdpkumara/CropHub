const cropIcons = {
  "Vegetables": [
    ["tomato", ["tomato", "tomatoes"]],
    ["carrot", ["carrot", "carrots"]],
    ["beetroot", ["beetroot", "beet", "beets"]],
    ["beans", ["beans", "bean", "green beans", "french beans"]],
    ["brinjal", ["brinjal", "eggplant", "aubergine"]],
    ["cabbage", ["cabbage"]],
    ["potato", ["potato", "potatoes"]],
    ["pumpkin", ["pumpkin"]],
    ["cucumber", ["cucumber"]],
    ["okra", ["okra", "ladies finger", "lady finger", "lady's finger", "bandakka"]],
    ["bitter-gourd", ["bitter gourd", "bitter melon", "karawila"]],
    ["leeks", ["leek", "leeks"]],
    ["radish", ["radish", "raddish", "daikon"]],
    ["green-chilli", ["green chilli", "green chili", "chilli", "chili", "chillies", "chilies"]],
    ["onion", ["onion", "onions", "shallot"]],
    ["luffa", ["luffa", "ridge gourd", "ridged gourd", "wetakolu"]]
  ],
  "Fruits": [
    ["banana", ["banana", "bananas"]],
    ["mango", ["mango", "mangoes"]],
    ["papaya", ["papaya", "papaw", "pawpaw"]],
    ["pineapple", ["pineapple", "pine apple"]],
    ["watermelon", ["watermelon", "water melon"]],
    ["avocado", ["avocado", "avacado"]],
    ["guava", ["guava"]],
    ["rambutan", ["rambutan"]],
    ["passion-fruit", ["passion fruit", "passionfruit"]],
    ["jackfruit", ["jackfruit", "jack fruit", "jak fruit"]]
  ],
  "Grains": [
    ["rice", ["rice", "paddy"]],
    ["corn", ["sweet corn", "corn", "maize"]],
    ["kurakkan", ["kurakkan", "finger millet", "ragi"]]
  ],
  "Pulses": [
    ["green-gram", ["green gram", "mung bean", "mung beans", "mung", "moong"]],
    ["cowpea", ["cowpea", "cow pea", "black eyed pea", "black-eyed pea"]],
    ["black-gram", ["black gram", "urad", "ulundu"]]
  ],
  "Other": [
    ["coconut", ["coconut", "coconuts"]]
  ]
};

export function cropIcon(crop) {
  const categories = ['Vegetables', 'Fruits', 'Grains', 'Pulses', 'Other'];
  const category = categories.includes(crop.category) ? crop.category : 'Other';
  const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const name = ' ' + normalize(crop.name) + ' ';
  const match = (cropIcons[category] || []).find(([, aliases]) =>
    aliases.some(alias => name.includes(' ' + normalize(alias) + ' ')));
  const filename = match ? match[0] : category.toLowerCase() + '-default';
  return '/images/crops/' + filename + '.png';
}

