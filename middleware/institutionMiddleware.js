const slugify = require('slugify');

const generateSlug = async (institution) => {
  // Generate a base slug from the name
  const baseSlug = slugify(institution.name, {
    lower: true,         // Convert to lowercase
    strict: true,        // Remove special characters
    remove: /[*+~.()'"!:@]/g // Optional: remove additional characters
  });

  // Set the slug on the instance
  institution.slug = baseSlug;

  // Optional: Check for uniqueness and append a number if needed
  const existing = await institution.sequelize.models.Institution.findOne({
    where: { slug: baseSlug },
    attributes: ['id']
  });

  if (existing && existing.id !== institution.id) {
    let counter = 1;
    let uniqueSlug = `${baseSlug}-${counter}`;
    while (await institution.sequelize.models.Institution.findOne({
      where: { slug: uniqueSlug },
      attributes: ['id']
    })) {
      counter++;
      uniqueSlug = `${baseSlug}-${counter}`;
    }
    institution.slug = uniqueSlug;
  }
};

module.exports = { generateSlug };