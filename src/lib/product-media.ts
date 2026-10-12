const productPhotos: Record<string, string> = {
    'mandarin-jam': '/images/products/mandarin-jam.webp',
    'carrot-jam': '/images/products/carrot-jam.webp',
    'strawberry-jam': '/images/products/strawberry-jam.webp',
    'pumpkin-jam': '/images/products/pumpkin-jam.webp',
    'carrot-juice': '/images/products/carrot-juice.webp',
    'peanut-butter': '/images/products/peanut-butter.webp',
    'jeju-gift': '/images/products/jeju-gift.webp',
};

// Preserve administrator photos, replacing only the original placeholders.
export function productImage(slug: string, image: string) {
    const placeholder = image === `/images/${slug}.svg` || (!image.startsWith('/') && !image.startsWith('https://'));
    return placeholder ? productPhotos[slug] ?? image : image;
}
