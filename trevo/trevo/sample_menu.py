"""A starter menu for a Nepali restaurant. PRICES ARE PLACEHOLDERS (not checked against a real menu):
the owner is told to edit them. Quantities are in grams, millilitres or pieces."""

# course -> [(dish, price in Rs)]
DISHES = {
	"Momo": [
		("Veg Momo", 150), ("Buff Steam Momo", 180), ("Chicken Steam Momo", 200), ("Chicken Fry Momo", 230),
		("Jhol Momo", 220), ("C Momo", 250), ("Kothey Momo", 240),
	],
	"Meals": [
		("Dal Bhat Veg Set", 350), ("Dal Bhat Chicken Set", 480), ("Dal Bhat Mutton Set", 650), ("Thakali Set", 600),
		("Newari Khaja Set", 550), ("Chicken Sekuwa", 420), ("Buff Choila", 350), ("Bara", 180), ("Chatamari", 200),
	],
	"Noodles & Rice": [
		("Veg Chowmein", 160), ("Chicken Chowmein", 200), ("Buff Chowmein", 180), ("Thukpa", 220),
		("Veg Fried Rice", 180), ("Chicken Fried Rice", 230), ("Chilli Chicken", 350),
	],
	"Snacks": [
		("Samosa", 60), ("Pakoda", 120), ("French Fries", 180), ("Aloo Sandeko", 150), ("Bhatmas Sandeko", 140), ("Chatpate", 120),
	],
	"Drinks": [
		("Masala Tea", 60), ("Milk Tea", 50), ("Black Tea", 40), ("Coffee", 120), ("Lassi", 140), ("Mango Lassi", 180),
		("Fresh Lime Soda", 120), ("Soft Drink", 80), ("Water 1L", 40),
	],
	"Desserts": [("Sel Roti", 80), ("Kheer", 120), ("Juju Dhau", 150), ("Gulab Jamun", 100)],
}

# ingredient -> (unit, price per kg / litre / piece in Rs, opening stock in kg / litre / pieces)
# PRICES ARE PLACEHOLDERS: type your real buying prices when you add a purchase.
INGREDIENTS = {
	"Flour": ("kg", 90, 25), "Cabbage": ("kg", 60, 10), "Onion": ("kg", 80, 15), "Buff meat": ("kg", 700, 15),
	"Chicken meat": ("kg", 450, 15), "Rice": ("kg", 120, 50), "Lentils": ("kg", 220, 15), "Noodles": ("kg", 200, 12),
	"Milk": ("litre", 110, 30), "Tea leaf": ("kg", 900, 2), "Sugar": ("kg", 120, 10), "Curd": ("litre", 160, 15),
	"Cooking oil": ("litre", 280, 20), "Mixed vegetables": ("kg", 100, 20), "Masala": ("kg", 800, 3), "Eggs": ("piece", 20, 60),
	"Potato": ("kg", 70, 25), "Chickpeas": ("kg", 200, 5), "Lime": ("piece", 10, 60), "Soda water": ("litre", 60, 20),
	"Coffee powder": ("kg", 2400, 1), "Mutton": ("kg", 1500, 8), "Sweet pickle": ("kg", 300, 3),
	"Soft drink bottle": ("piece", 50, 48), "Water bottle 1L": ("piece", 25, 48), "Rice flour": ("kg", 130, 8),
	"Ghee": ("kg", 1400, 2), "Samosa sheet": ("piece", 5, 100), "Gram flour": ("kg", 160, 5), "Mango pulp": ("kg", 400, 4),
	"Dumpling sauce": ("kg", 300, 6), "Paneer": ("kg", 900, 3), "Beaten rice": ("kg", 150, 8),
}

# dish -> (portions made, [(ingredient, qty in g / ml / pieces)])
RECIPES = {
	"Veg Momo": (1, [("Flour", 80), ("Cabbage", 60), ("Onion", 20), ("Masala", 5), ("Dumpling sauce", 30)]),
	"Buff Steam Momo": (1, [("Flour", 80), ("Buff meat", 70), ("Onion", 20), ("Masala", 5), ("Dumpling sauce", 30)]),
	"Chicken Steam Momo": (1, [("Flour", 80), ("Chicken meat", 70), ("Onion", 20), ("Masala", 5), ("Dumpling sauce", 30)]),
	"Chicken Fry Momo": (1, [("Flour", 80), ("Chicken meat", 70), ("Onion", 20), ("Cooking oil", 30), ("Dumpling sauce", 30)]),
	"Jhol Momo": (1, [("Flour", 80), ("Chicken meat", 70), ("Onion", 20), ("Masala", 8), ("Dumpling sauce", 80)]),
	"C Momo": (1, [("Flour", 80), ("Chicken meat", 70), ("Onion", 30), ("Cooking oil", 25), ("Masala", 8)]),
	"Kothey Momo": (1, [("Flour", 80), ("Buff meat", 70), ("Onion", 20), ("Cooking oil", 20)]),
	"Dal Bhat Veg Set": (1, [("Rice", 250), ("Lentils", 80), ("Mixed vegetables", 120), ("Potato", 60), ("Cooking oil", 15)]),
	"Dal Bhat Chicken Set": (1, [("Rice", 250), ("Lentils", 80), ("Chicken meat", 120), ("Mixed vegetables", 100), ("Cooking oil", 25)]),
	"Dal Bhat Mutton Set": (1, [("Rice", 250), ("Lentils", 80), ("Mutton", 130), ("Mixed vegetables", 100), ("Cooking oil", 25)]),
	"Thakali Set": (1, [("Rice", 250), ("Lentils", 80), ("Chicken meat", 100), ("Ghee", 15), ("Mixed vegetables", 100)]),
	"Newari Khaja Set": (1, [("Beaten rice", 100), ("Buff meat", 80), ("Potato", 60), ("Chickpeas", 40), ("Cooking oil", 20)]),
	"Chicken Sekuwa": (1, [("Chicken meat", 200), ("Masala", 10), ("Cooking oil", 15)]),
	"Buff Choila": (1, [("Buff meat", 180), ("Onion", 30), ("Masala", 10), ("Cooking oil", 15)]),
	"Bara": (1, [("Lentils", 80), ("Cooking oil", 40), ("Masala", 4)]),
	"Chatamari": (1, [("Rice flour", 100), ("Buff meat", 40), ("Eggs", 1), ("Cooking oil", 15)]),
	"Veg Chowmein": (1, [("Noodles", 150), ("Mixed vegetables", 80), ("Cooking oil", 15)]),
	"Chicken Chowmein": (1, [("Noodles", 150), ("Chicken meat", 70), ("Mixed vegetables", 50), ("Cooking oil", 15)]),
	"Buff Chowmein": (1, [("Noodles", 150), ("Buff meat", 70), ("Mixed vegetables", 50), ("Cooking oil", 15)]),
	"Thukpa": (1, [("Noodles", 150), ("Chicken meat", 60), ("Mixed vegetables", 60), ("Masala", 5)]),
	"Veg Fried Rice": (1, [("Rice", 200), ("Mixed vegetables", 80), ("Cooking oil", 15), ("Eggs", 1)]),
	"Chicken Fried Rice": (1, [("Rice", 200), ("Chicken meat", 70), ("Cooking oil", 15), ("Eggs", 1)]),
	"Chilli Chicken": (1, [("Chicken meat", 200), ("Onion", 40), ("Cooking oil", 30), ("Masala", 8)]),
	"Samosa": (1, [("Samosa sheet", 1), ("Potato", 60), ("Cooking oil", 20), ("Masala", 3)]),
	"Pakoda": (1, [("Gram flour", 60), ("Onion", 80), ("Cooking oil", 40)]),
	"French Fries": (1, [("Potato", 200), ("Cooking oil", 50)]),
	"Aloo Sandeko": (1, [("Potato", 200), ("Onion", 20), ("Masala", 5), ("Cooking oil", 10)]),
	"Bhatmas Sandeko": (1, [("Chickpeas", 100), ("Onion", 20), ("Masala", 5), ("Cooking oil", 10)]),
	"Chatpate": (1, [("Noodles", 40), ("Onion", 20), ("Potato", 30), ("Masala", 4), ("Lime", 1)]),
	"Masala Tea": (1, [("Milk", 120), ("Tea leaf", 3), ("Sugar", 10), ("Masala", 1)]),
	"Milk Tea": (1, [("Milk", 150), ("Tea leaf", 3), ("Sugar", 10)]),
	"Black Tea": (1, [("Tea leaf", 3), ("Sugar", 8)]),
	"Coffee": (1, [("Milk", 150), ("Coffee powder", 6), ("Sugar", 10)]),
	"Lassi": (1, [("Curd", 200), ("Sugar", 20)]),
	"Mango Lassi": (1, [("Curd", 180), ("Mango pulp", 60), ("Sugar", 15)]),
	"Fresh Lime Soda": (1, [("Lime", 1), ("Soda water", 250), ("Sugar", 20)]),
	"Soft Drink": (1, [("Soft drink bottle", 1)]),
	"Water 1L": (1, [("Water bottle 1L", 1)]),
	"Sel Roti": (1, [("Rice flour", 80), ("Sugar", 20), ("Ghee", 10), ("Cooking oil", 40)]),
	"Kheer": (1, [("Rice", 30), ("Milk", 200), ("Sugar", 30)]),
	"Juju Dhau": (1, [("Curd", 200), ("Sugar", 25)]),
	"Gulab Jamun": (1, [("Milk", 60), ("Flour", 20), ("Sugar", 40), ("Cooking oil", 20)]),
}

TABLES = ["T1", "T2", "T3", "T4", "T5", "T6"]

# A neighbourhood cafe. PRICES ARE PLACEHOLDERS too. course -> [(dish, price in Rs, needs the kitchen)]
# Hot food and barista drinks go to the kitchen (barista) screen; cakes, cookies and bottles are served from
# the counter, so they never make a kitchen ticket.
CAFE_DISHES = {
	"Coffee": [
		("Espresso", 120, True), ("Americano", 150, True), ("Cappuccino", 200, True), ("Cafe Latte", 210, True),
		("Cafe Mocha", 240, True), ("Iced Coffee", 220, True),
	],
	"Tea and More": [
		("Masala Tea Cup", 70, True), ("Green Tea Cup", 90, True), ("Hot Chocolate", 230, True), ("Lemon Iced Tea", 160, True),
	],
	"Light Bites": [
		("Veg Sandwich", 220, True), ("Chicken Sandwich", 280, True), ("Grilled Cheese Toast", 240, True),
		("French Fries Plate", 190, True), ("Steamed Momo Plate", 180, True),
	],
	"Cakes": [
		("Chocolate Cake Slice", 220, False), ("Cheesecake Slice", 260, False), ("Red Velvet Slice", 250, False),
		("Banana Bread Slice", 150, False),
	],
	"Cookies and Pastry": [
		("Choco Chip Cookie", 90, False), ("Butter Croissant", 130, False), ("Cinnamon Roll", 160, False),
		("Brownie", 140, False),
	],
	"Bottled Drinks": [
		("Water 1L Bottle", 40, False), ("Soft Drink Can", 90, False), ("Packed Juice", 100, False),
	],
}

# The cafe's stock. Cakes, pastries, cookies and bottles are BOUGHT READY-MADE: each is counted in pieces with its own
# buying cost ("<dish> (bought)"), and selling one takes one piece out of the branch's stock at that cost (Cost of Goods Sold).
# Coffee, tea and the light bites are MADE from ingredients, so a cup takes its grams and millilitres out.
# ingredient -> (unit, price per kg / litre / piece in Rs, opening stock in kg / litre / pieces). PLACEHOLDER PRICES.
READY_MADE = {
	"Chocolate Cake Slice": (110, 24), "Cheesecake Slice": (130, 24), "Red Velvet Slice": (125, 24), "Banana Bread Slice": (70, 24),
	"Choco Chip Cookie": (40, 48), "Butter Croissant": (65, 36), "Cinnamon Roll": (80, 36), "Brownie": (70, 36),
	"Water 1L Bottle": (22, 48), "Soft Drink Can": (52, 48), "Packed Juice": (58, 48),
}
CAFE_INGREDIENTS = {
	"Milk": ("litre", 110, 30), "Tea leaf": ("kg", 900, 2), "Sugar": ("kg", 120, 10), "Masala": ("kg", 800, 3),
	"Coffee powder": ("kg", 2400, 3), "Chocolate syrup": ("litre", 600, 4), "Green tea bag": ("piece", 8, 100),
	"Lime": ("piece", 10, 60), "Bread": ("piece", 6, 120), "Cheese slice": ("piece", 18, 80), "Mixed vegetables": ("kg", 100, 10),
	"Chicken meat": ("kg", 450, 8), "Potato": ("kg", 70, 15), "Cooking oil": ("litre", 280, 10), "Ghee": ("kg", 1400, 1),
	"Flour": ("kg", 90, 10), "Onion": ("kg", 80, 8), "Dumpling sauce": ("kg", 300, 3),
	**{f"{name} (bought)": ("piece", cost, qty) for name, (cost, qty) in READY_MADE.items()},
}
CAFE_RECIPES = {
	"Espresso": (1, [("Coffee powder", 18)]),
	"Americano": (1, [("Coffee powder", 18)]),
	"Cappuccino": (1, [("Coffee powder", 18), ("Milk", 120), ("Sugar", 5)]),
	"Cafe Latte": (1, [("Coffee powder", 18), ("Milk", 200), ("Sugar", 5)]),
	"Cafe Mocha": (1, [("Coffee powder", 18), ("Milk", 150), ("Chocolate syrup", 30)]),
	"Iced Coffee": (1, [("Coffee powder", 18), ("Milk", 150), ("Sugar", 15)]),
	"Masala Tea Cup": (1, [("Milk", 120), ("Tea leaf", 3), ("Sugar", 10), ("Masala", 1)]),
	"Green Tea Cup": (1, [("Green tea bag", 1)]),
	"Hot Chocolate": (1, [("Milk", 200), ("Chocolate syrup", 40)]),
	"Lemon Iced Tea": (1, [("Tea leaf", 3), ("Lime", 1), ("Sugar", 20)]),
	"Veg Sandwich": (1, [("Bread", 2), ("Mixed vegetables", 60), ("Cheese slice", 1)]),
	"Chicken Sandwich": (1, [("Bread", 2), ("Chicken meat", 60), ("Cheese slice", 1)]),
	"Grilled Cheese Toast": (1, [("Bread", 2), ("Cheese slice", 2), ("Ghee", 5)]),
	"French Fries Plate": (1, [("Potato", 200), ("Cooking oil", 50)]),
	"Steamed Momo Plate": (1, [("Flour", 80), ("Chicken meat", 70), ("Onion", 20), ("Dumpling sauce", 30)]),
	**{name: (1, [(f"{name} (bought)", 1)]) for name in READY_MADE},
}
