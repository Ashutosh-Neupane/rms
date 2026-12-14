"""Bikram Sambat (BS, the Nepali calendar) <-> AD date conversion and Nepal fiscal-year helpers.

Credit: the month-length table in data/nepali_calendar.csv (BS 2000-2100) is taken from the
open-source `nepal_compliance` app by Yarsa Labs Pvt. Ltd. (nepali_date_utils/data/nepali_calendar.csv),
licensed GNU GPL v3. Original licence notice: https://github.com/yarsa/nepal_compliance (LICENSE).
The conversion code below is written for Trevo Restaurant and does not depend on that app.

Anchor: 1943-04-14 AD = 2000-01-01 BS (Baisakh 1).
Nepal fiscal year: Shrawan 1 (month 4) of BS year Y to the end of Ashadh (month 3) of Y+1, labelled "Y/YY+1".
"""

import csv
import os
from datetime import date, timedelta

BASE_AD = date(1943, 4, 14)
BASE_BS_YEAR = 2000

MONTH_NAMES = [
	"Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
	"Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
]
FISCAL_START_MONTH = 4  # Shrawan

_calendar = None


def _load():
	global _calendar
	if _calendar is None:
		path = os.path.join(os.path.dirname(__file__), "data", "nepali_calendar.csv")
		cal = {}
		with open(path, encoding="utf-8") as f:
			for row in csv.reader(f):
				if not row or row[0].startswith("#") or not row[0].strip().isdigit():
					continue
				cal[int(row[0])] = [int(x) for x in row[1:13]]
		_calendar = cal
	return _calendar


def _year_days(year):
	return sum(_load()[year])


def ad_to_bs(value):
	"""AD date -> (year, month, day) in BS."""
	cal = _load()
	d = value if isinstance(value, date) else date.fromisoformat(str(value)[:10])
	offset = (d - BASE_AD).days
	if offset < 0:
		raise ValueError("Date is before BS 2000-01-01")
	year = BASE_BS_YEAR
	while True:
		if year not in cal:
			raise ValueError("Date is beyond the BS calendar table")
		days = sum(cal[year])
		if offset < days:
			break
		offset -= days
		year += 1
	for month, length in enumerate(cal[year], start=1):
		if offset < length:
			return year, month, offset + 1
		offset -= length
	raise ValueError("unreachable")


def bs_to_ad(year, month, day):
	"""BS (year, month, day) -> AD date."""
	cal = _load()
	if year not in cal or not 1 <= month <= 12 or not 1 <= day <= cal[year][month - 1]:
		raise ValueError(f"Invalid BS date {year}-{month}-{day}")
	offset = sum(_year_days(y) for y in range(BASE_BS_YEAR, year))
	offset += sum(cal[year][: month - 1]) + day - 1
	return BASE_AD + timedelta(days=offset)


def format_bs(value, sep="-"):
	"""'2083-04-01' for an AD date; '' for empty input."""
	if not value:
		return ""
	y, m, d = ad_to_bs(value)
	return f"{y}{sep}{m:02d}{sep}{d:02d}"


def bs_month_range(year, month):
	"""(first AD date, last AD date) of a BS month."""
	return bs_to_ad(year, month, 1), bs_to_ad(year, month, _load()[year][month - 1])


def fiscal_year_start(value):
	"""BS year in which the fiscal year containing the AD date starts (2082 for FY 2082/83)."""
	y, m, _d = ad_to_bs(value)
	return y if m >= FISCAL_START_MONTH else y - 1


def fiscal_year_label(start_year):
	return f"{start_year}/{str(start_year + 1)[-2:]}"


def fiscal_year_range(start_year):
	"""(first AD date, last AD date) of the fiscal year that starts in BS `start_year`."""
	start = bs_to_ad(start_year, FISCAL_START_MONTH, 1)
	end = bs_month_range(start_year + 1, FISCAL_START_MONTH - 1)[1]
	return start, end


def fiscal_months(start_year):
	"""The 12 months of a fiscal year in order: [{bs_year, bs_month, name, from_date, to_date}]."""
	out = []
	for i in range(12):
		month = (FISCAL_START_MONTH - 1 + i) % 12 + 1
		year = start_year if month >= FISCAL_START_MONTH else start_year + 1
		first, last = bs_month_range(year, month)
		out.append({
			"bs_year": year, "bs_month": month, "name": MONTH_NAMES[month - 1],
			"label": f"{MONTH_NAMES[month - 1]} {year}",
			"from_date": first.isoformat(), "to_date": last.isoformat(),
		})
	return out
