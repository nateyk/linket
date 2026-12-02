<?php

return [
    'downloads' => [
        'title' => 'Sell ebooks and digital downloads',
        'description' => 'Open a storefront for ebooks, templates, guides, and creative files. Buyers can access eligible paid downloads after their order is confirmed.',
        'image' => 'images/landing/creator-checkout.svg',
        'image_alt' => 'A digital product presented at Linket checkout',
        'benefits' => [
            'Sell work you already make' => 'Publish an original revision guide, a budget template, or an editable design file.',
            'Show buyers what they get' => 'Add a cover, describe the file format, and explain any software they need to use it.',
            'Give buyers access after payment' => 'Customers can access eligible paid downloads after Linket confirms their payment.',
        ],
        'steps' => [
            'Prepare your file and check that it opens on a phone.',
            'Add your cover, description, and price to a product listing.',
            'Publish the listing and share your storefront with customers.',
        ],
        'questions' => [
            'What can I sell as a digital download?' => 'Original ebooks, PDF guides, templates, and other eligible files are good starting points. Publish only work you have permission to sell.',
            'How do buyers get their file?' => 'Eligible paid downloads are available after Linket confirms payment.',
        ],
        'related' => ['storefront-builder', 'creator-payments', 'courses'],
    ],
    'courses' => [
        'title' => 'Create and sell online courses',
        'description' => 'Turn what you teach into organized online lessons and give learners one place to buy and return to your course.',
        'overview' => [
            'title' => 'A course your learners can follow',
            'items' => ['Introduction', 'Core lessons', 'Practice and recap'],
        ],
        'benefits' => [
            'Teach a specific skill' => 'Build a course around one clear outcome, such as preparing for an exam or learning basic bookkeeping.',
            'Organize lessons in order' => 'Group related lessons so learners can follow the material from the first topic to the last.',
            'Give learners a place to return' => 'Learners can return to the course after access is granted for an eligible confirmed order.',
        ],
        'steps' => [
            'Decide what learners should be able to do by the end.',
            'Organize related lessons into sections and explain what learners need to start.',
            'Publish the course listing, set your price, and share it from your storefront.',
        ],
        'questions' => [
            'Who can publish a course?' => 'Teachers, tutors, and independent professionals can publish courses based on expertise they have the right to share.',
            'When can a buyer access an eligible paid course?' => 'Linket grants access after payment confirmation.',
        ],
        'related' => ['downloads', 'storefront-builder', 'creator-payments'],
    ],
    'services' => [
        'title' => 'Put your services in front of customers',
        'description' => 'Publish a service listing for tutoring, design, photography, or consulting so customers can see what you offer and send an inquiry.',
        'overview' => [
            'title' => 'Example listing',
            'items' => ['Product photography', 'Studio product photos for online shops', 'Send an inquiry'],
        ],
        'benefits' => [
            'Describe your offer clearly' => 'Tell customers what is included, who you work with, and what they should prepare before reaching out.',
            'Show examples of your work' => 'Use your storefront and listing to introduce yourself and share relevant examples.',
            'Receive inquiries from interested customers' => 'Give customers a way to ask about availability, scope, and pricing.',
        ],
        'steps' => [
            'Choose one service you already deliver.',
            'Write a simple description and add examples.',
            'Publish the listing and share it where customers can find you.',
        ],
        'questions' => [
            'How do customers hire me?' => 'They can reach out through your published service listing. You can then discuss the work and agree on the details.',
            'Can I sell a product and offer a service from the same store?' => 'Yes. Your storefront can show service listings alongside digital products and courses.',
        ],
        'related' => ['storefront-builder', 'downloads', 'insights'],
    ],
    'storefront-builder' => [
        'title' => 'Build a storefront that feels like your business',
        'description' => 'Bring your profile, digital products, courses, and services together on a branded storefront you can share with customers.',
        'image' => 'images/landing/creator-storefront.svg',
        'image_alt' => 'A branded Linket storefront with product listings',
        'benefits' => [
            'Put your brand up front' => 'Add your profile information, images, and colors so customers can recognize your work.',
            'Show all your offers together' => 'Give visitors a place to browse digital downloads, open a course listing, or ask about a service.',
            'Share your storefront anywhere' => 'Use your Linket address in your social bio, on Telegram, or in a message to a customer.',
        ],
        'steps' => [
            'Create your storefront and add your profile details.',
            'Choose how your page looks and publish your first offer.',
            'Preview your page on mobile and share the storefront address.',
        ],
        'questions' => [
            'Do I need a website to start?' => 'You can build and share a Linket storefront directly from your account.',
            'Can I update my storefront later?' => 'Yes. You can update your profile, storefront appearance, and offers from your dashboard.',
        ],
        'related' => ['downloads', 'services', 'insights'],
    ],
    'creator-payments' => [
        'title' => 'Follow checkout, orders, and payouts',
        'description' => 'Use Chapa checkout for eligible digital products and follow payment confirmation, digital access, and eligible withdrawal requests from Linket.',
        'image' => 'images/landing/creator-checkout.svg',
        'image_alt' => 'An example Linket digital product checkout',
        'benefits' => [
            'Offer eligible Chapa checkout' => 'Customers complete payment through Chapa for supported paid digital offers.',
            'Know when a purchase is confirmed' => 'Linket updates the order and grants digital access after payment verification.',
            'Track eligible withdrawal requests' => 'Follow payout review and settlement from your dashboard using an approved payout account.',
        ],
        'steps' => [
            'Publish an eligible paid digital product.',
            'Check the order status after a customer checks out.',
            'Request an eligible withdrawal and follow its settlement status.',
        ],
        'questions' => [
            'Does a confirmed order mean my payout has arrived?' => 'A confirmed order records the customer purchase. Check the withdrawal status separately for settlement.',
            'Where can I see current plan limits and fees?' => 'Check Linket’s pricing page for the current plans and their terms.',
        ],
        'related' => ['downloads', 'courses', 'insights'],
    ],
    'insights' => [
        'title' => 'See how people find your storefront',
        'description' => 'Review storefront visits, clicks, and referral sources to understand how people discover and engage with your offers.',
        'image' => 'images/landing/insights.webp',
        'image_alt' => 'Linket insights with activity and referral data',
        'benefits' => [
            'Review activity over time' => 'Use a date range that matches the campaign or storefront update you want to review.',
            'Find your traffic sources' => 'See which sources brought people to your storefront when referral data is available.',
            'Use activity to guide updates' => 'Look for patterns in visits and clicks when choosing which offers to promote next.',
        ],
        'steps' => [
            'Share your storefront through the channels you use.',
            'Open Insights and choose a date range.',
            'Review visits and referrals alongside your confirmed orders.',
        ],
        'questions' => [
            'Where do I see confirmed orders?' => 'Use Orders & Sales for purchase activity and Insights for storefront engagement.',
            'Can I see where every visitor came from?' => 'Some visits may have no referral information.',
        ],
        'related' => ['storefront-builder', 'creator-payments', 'services'],
    ],
];
