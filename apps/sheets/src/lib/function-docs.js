/**
 * Documentation of every spreadsheet function the engine knows (HyperFormula 3.5.0 plus hf-plugins.js), and the pure
 * helpers behind the formula bar: function autocomplete, the argument hint and the "Insert function" dialog.
 *
 * The data is one compact table (TABLE below). Each line is `NAME(args) | description` under an `@Category` header.
 * In a signature, `[x]` is optional and `...` repeats the last argument (or the last bracketed group before it).
 * `NAME ~ TARGET | description` is an older name for TARGET: it shares TARGET's arguments (the description is optional).
 * A test in agents/.scratchpad/sheets/fdocs checks the table against the engine's registered functions and argument counts.
 */
import {parseCell} from "./addr.js";

export const FUNCTION_CATEGORIES = ["Math", "Statistical", "Logical", "Text", "Date & time", "Lookup & reference", "Financial",
  "Information", "Engineering", "Array", "Database", "Other"];

const CATEGORY_MARK = "@";  // a table line starting with this names the category of the lines below it
const ALIAS_MARK = "~";  // `NAME ~ TARGET` in a table line
const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_.]*/;  // function names and argument names (dots occur in names like RANK.EQ)
const MIN_PREFIX_MATCHES = 8;  // suggestFunctions adds "contains" matches when fewer names than this start with the prefix

const TABLE = `
@Math
ABS(number) | Returns the absolute value of a number.
ACOS(number) | Returns the arccosine of a number, in radians.
ACOSH(number) | Returns the inverse hyperbolic cosine of a number.
ACOT(number) | Returns the arccotangent of a number, in radians.
ACOTH(number) | Returns the inverse hyperbolic cotangent of a number.
AGGREGATE(function, options, ref1, [ref2], ...) | Runs a numbered summary function, optionally skipping errors or hidden rows.
ARABIC(text) | Converts a Roman numeral to a number.
ASIN(number) | Returns the arcsine of a number, in radians.
ASINH(number) | Returns the inverse hyperbolic sine of a number.
ATAN(number) | Returns the arctangent of a number, in radians.
ATAN2(x, y) | Returns the angle of the point (x, y) from the x axis, in radians.
ATANH(number) | Returns the inverse hyperbolic tangent of a number.
BASE(number, radix, [min_length]) | Writes a whole number as text in another base, padded to a minimum length.
CEILING(number, significance) | Rounds a number up to the nearest multiple of significance.
CEILING.MATH(number, [significance], [mode]) | Rounds up to a multiple; mode picks the direction for negative numbers.
CEILING.PRECISE(number, [significance]) | Rounds up to the nearest multiple, ignoring the sign of significance.
COMBIN(n, k) | Counts the ways to choose k items from n when order does not matter.
COMBINA(n, k) | Counts the ways to choose k items from n, allowing repeats.
COS(angle) | Returns the cosine of an angle in radians.
COSH(number) | Returns the hyperbolic cosine of a number.
COT(angle) | Returns the cotangent of an angle in radians.
COTH(number) | Returns the hyperbolic cotangent of a number.
CSC(angle) | Returns the cosecant of an angle in radians.
CSCH(number) | Returns the hyperbolic cosecant of a number.
DECIMAL(text, radix) | Converts text written in the given base to a decimal number.
DEGREES(angle) | Converts an angle from radians to degrees.
EVEN(number) | Rounds a number away from zero to the nearest even integer.
EXP(number) | Returns e raised to the given power.
FACT(number) | Returns the factorial of a number.
FACTDOUBLE(number) | Returns the double factorial of a number (n times n-2 times n-4 ...).
FLOOR(number, significance) | Rounds a number down to the nearest multiple of significance.
FLOOR.MATH(number, [significance], [mode]) | Rounds down to a multiple; mode picks the direction for negative numbers.
FLOOR.PRECISE(number, [significance]) | Rounds down to the nearest multiple, ignoring the sign of significance.
GCD(number1, [number2], ...) | Returns the greatest common divisor of the numbers.
INT(number) | Rounds a number down to the nearest integer.
ISO.CEILING ~ CEILING.PRECISE | Rounds up to the nearest multiple, like CEILING.PRECISE.
LCM(number1, [number2], ...) | Returns the least common multiple of the numbers.
LN(number) | Returns the natural logarithm of a number.
LOG(number, [base]) | Returns the logarithm of a number to a base (default 10).
LOG10(number) | Returns the base-10 logarithm of a number.
MOD(number, divisor) | Returns the remainder after dividing a number by a divisor.
MROUND(number, multiple) | Rounds a number to the nearest multiple.
MULTINOMIAL(number1, [number2], ...) | Returns the factorial of the sum divided by the product of the factorials.
ODD(number) | Rounds a number away from zero to the nearest odd integer.
PI() | Returns the number pi, 3.14159265358979.
POWER(number, power) | Returns a number raised to a power.
PRODUCT(number1, [number2], ...) | Multiplies all the numbers together.
QUOTIENT(numerator, denominator) | Returns the integer part of a division.
RADIANS(angle) | Converts an angle from degrees to radians.
RAND() | Returns a random number from 0 up to (not including) 1; changes on every recalculation.
RANDBETWEEN(low, high) | Returns a random whole number between low and high; changes on every recalculation.
ROMAN(number, [form]) | Writes a number as a Roman numeral (form 0 is classic, higher is more concise).
ROUND(number, [digits]) | Rounds a number to a number of decimal digits.
ROUNDDOWN(number, [digits]) | Rounds a number toward zero to a number of decimal digits.
ROUNDUP(number, [digits]) | Rounds a number away from zero to a number of decimal digits.
SEC(angle) | Returns the secant of an angle in radians.
SECH(number) | Returns the hyperbolic secant of a number.
SERIESSUM(x, n, m, coefficients) | Adds up a power series: each coefficient times x to a growing power.
SIGN(number) | Returns 1 for a positive number, -1 for a negative number and 0 for zero.
SIN(angle) | Returns the sine of an angle in radians.
SINH(number) | Returns the hyperbolic sine of a number.
SQRT(number) | Returns the positive square root of a number.
SQRTPI(number) | Returns the square root of a number times pi.
SUBTOTAL(function_code, range1, [range2], ...) | Summarizes ranges with a numbered function (1 average, 9 sum, 4 max ...).
SUM(number1, [number2], ...) | Adds up numbers and ranges.
SUMIF(range, criteria, [sum_range]) | Adds up the cells that meet one condition.
SUMIFS(sum_range, criteria_range1, criteria1, [criteria_range2, criteria2], ...) | Adds up the cells that meet all of several conditions.
SUMPRODUCT(array1, [array2], ...) | Multiplies matching entries of the arrays and adds the products.
SUMSQ(number1, [number2], ...) | Adds up the squares of the numbers.
SUMX2MY2(array_x, array_y) | Adds up the differences of squares of matching entries (x squared minus y squared).
SUMX2PY2(array_x, array_y) | Adds up the sums of squares of matching entries (x squared plus y squared).
SUMXMY2(array_x, array_y) | Adds up the squares of the differences of matching entries.
TAN(angle) | Returns the tangent of an angle in radians.
TANH(number) | Returns the hyperbolic tangent of a number.
TRUNC ~ ROUNDDOWN | Cuts a number toward zero at the given digit, like ROUNDDOWN.

@Statistical
AVEDEV(number1, [number2], ...) | Returns the average absolute distance of the values from their mean.
AVERAGE(number1, [number2], ...) | Returns the mean of the numbers.
AVERAGEA(value1, [value2], ...) | Returns the mean, counting text as 0 and TRUE as 1.
AVERAGEIF(range, criteria, [average_range]) | Returns the mean of the cells that meet one condition.
AVERAGEIFS(average_range, criteria_range1, criteria1, [criteria_range2, criteria2], ...) | Returns the mean of the cells that meet all of several conditions.
BETA.DIST(x, alpha, beta, cumulative, [lower_bound], [upper_bound]) | Returns the beta distribution.
BETA.INV(probability, alpha, beta, [lower_bound], [upper_bound]) | Returns the inverse of the cumulative beta distribution.
BETADIST ~ BETA.DIST
BETAINV ~ BETA.INV
BINOM.DIST(successes, trials, probability, cumulative) | Returns the binomial distribution probability.
BINOM.DIST.RANGE(trials, probability, successes, [successes2]) | Returns the binomial probability of a range of success counts.
BINOM.INV(trials, probability, alpha) | Returns the smallest success count whose cumulative binomial reaches alpha.
BINOMDIST ~ BINOM.DIST
CHIDIST ~ CHISQ.DIST.RT
CHIINV ~ CHISQ.INV.RT
CHISQ.DIST(x, degrees_freedom, cumulative) | Returns the left-tailed chi-squared distribution.
CHISQ.DIST.RT(x, degrees_freedom) | Returns the right-tailed chi-squared probability.
CHISQ.INV(probability, degrees_freedom) | Returns the inverse of the left-tailed chi-squared distribution.
CHISQ.INV.RT(probability, degrees_freedom) | Returns the inverse of the right-tailed chi-squared distribution.
CHISQ.TEST(actual_range, expected_range) | Returns the chi-squared test probability for observed versus expected counts.
CHIDISTRT ~ CHISQ.DIST.RT
CHIINVRT ~ CHISQ.INV.RT
CHITEST ~ CHISQ.TEST
CONFIDENCE ~ CONFIDENCE.NORM
CONFIDENCE.NORM(alpha, standard_dev, size) | Returns the margin of a normal-distribution confidence interval for a mean.
CONFIDENCE.T(alpha, standard_dev, size) | Returns the margin of a Student t confidence interval for a mean.
CORREL(array1, array2) | Returns the correlation coefficient of two data sets.
COUNT(value1, [value2], ...) | Counts the numbers in the arguments.
COUNTA(value1, [value2], ...) | Counts the values that are not empty.
COUNTBLANK(range1, [range2], ...) | Counts the empty cells in the ranges.
COUNTIF(range, criteria) | Counts the cells that meet one condition.
COUNTIFS(criteria_range1, criteria1, [criteria_range2, criteria2], ...) | Counts the cells that meet all of several conditions.
COUNTUNIQUE(value1, [value2], ...) | Counts the distinct values in the arguments.
COVAR ~ COVARIANCE.P
COVARIANCE.P(array1, array2) | Returns the population covariance of two data sets.
COVARIANCE.S(array1, array2) | Returns the sample covariance of two data sets.
COVARIANCEP ~ COVARIANCE.P
COVARIANCES ~ COVARIANCE.S
CRITBINOM ~ BINOM.INV
DEVSQ(number1, [number2], ...) | Returns the sum of squared distances from the mean.
EXPON.DIST(x, lambda, cumulative) | Returns the exponential distribution.
EXPONDIST ~ EXPON.DIST
F.DIST(x, degrees_freedom1, degrees_freedom2, cumulative) | Returns the left-tailed F distribution.
F.DIST.RT(x, degrees_freedom1, degrees_freedom2) | Returns the right-tailed F distribution probability.
F.INV(probability, degrees_freedom1, degrees_freedom2) | Returns the inverse of the left-tailed F distribution.
F.INV.RT(probability, degrees_freedom1, degrees_freedom2) | Returns the inverse of the right-tailed F distribution.
F.TEST(array1, array2) | Returns the two-tailed probability that two variances are equal.
FDIST ~ F.DIST.RT
FDISTRT ~ F.DIST.RT
FINV ~ F.INV.RT
FINVRT ~ F.INV.RT
FISHER(x) | Returns the Fisher transformation of x.
FISHERINV(y) | Returns the inverse Fisher transformation of y.
FORECAST ~ FORECAST.LINEAR
FORECAST.LINEAR(x, known_ys, known_xs) | Predicts a y value at x from a straight line fitted to the known points.
FREQUENCY(data, bins) | Counts how many values fall in each bin; returns a vertical array.
FTEST ~ F.TEST
GAMMA(number) | Returns the gamma function value of a number.
GAMMA.DIST(x, alpha, beta, cumulative) | Returns the gamma distribution.
GAMMA.INV(probability, alpha, beta) | Returns the inverse of the gamma distribution.
GAMMADIST ~ GAMMA.DIST
GAMMAINV ~ GAMMA.INV
GAMMALN(number) | Returns the natural logarithm of the gamma function.
GAMMALN.PRECISE ~ GAMMALN
GAUSS(z) | Returns the probability that a standard normal value lies between 0 and z.
GEOMEAN(number1, [number2], ...) | Returns the geometric mean of positive numbers.
GROWTH(known_ys, [known_xs], [new_xs], [const]) | Fits an exponential curve to the points and predicts y values on it.
HARMEAN(number1, [number2], ...) | Returns the harmonic mean of positive numbers.
HYPGEOM.DIST(sample_s, number_sample, population_s, number_pop, cumulative) | Returns the hypergeometric distribution.
HYPGEOMDIST ~ HYPGEOM.DIST
INTERCEPT(known_ys, known_xs) | Returns where the best-fit line crosses the y axis.
KURT(value1, [value2], ...) | Returns the kurtosis (peakedness) of a data set.
LARGE(array, k) | Returns the k-th largest value in a data set.
LINEST(known_ys, [known_xs], [const], [stats]) | Fits a straight line (least squares); returns slope and intercept, or full statistics.
LOGEST(known_ys, [known_xs], [const], [stats]) | Fits an exponential curve; returns its coefficients, or full statistics.
LOGINV ~ LOGNORM.INV
LOGNORM.DIST(x, mean, standard_dev, cumulative) | Returns the lognormal distribution.
LOGNORM.INV(probability, mean, standard_dev) | Returns the inverse of the lognormal distribution.
LOGNORMDIST ~ LOGNORM.DIST
LOGNORMINV ~ LOGNORM.INV
MAX(number1, [number2], ...) | Returns the largest number.
MAXA(value1, [value2], ...) | Returns the largest value, counting text as 0 and TRUE as 1.
MAXIFS(max_range, criteria_range1, criteria1, [criteria_range2, criteria2], ...) | Returns the largest value among cells that meet all the conditions.
MEDIAN(number1, [number2], ...) | Returns the middle value of the numbers.
MIN(number1, [number2], ...) | Returns the smallest number.
MINA(value1, [value2], ...) | Returns the smallest value, counting text as 0 and TRUE as 1.
MINIFS(min_range, criteria_range1, criteria1, [criteria_range2, criteria2], ...) | Returns the smallest value among cells that meet all the conditions.
MODE ~ MODE.SNGL
MODE.MULT(number1, [number2], ...) | Returns a vertical array of the most frequent values.
MODE.SNGL(number1, [number2], ...) | Returns the most frequent value.
NEGBINOM.DIST(failures, successes, probability, cumulative) | Returns the negative binomial distribution.
NEGBINOMDIST ~ NEGBINOM.DIST
NORM.DIST(x, mean, standard_dev, cumulative) | Returns the normal distribution for a mean and standard deviation.
NORM.INV(probability, mean, standard_dev) | Returns the inverse of the normal distribution.
NORM.S.DIST(z, cumulative) | Returns the standard normal distribution.
NORM.S.INV(probability) | Returns the inverse of the standard normal distribution.
NORMDIST ~ NORM.DIST
NORMINV ~ NORM.INV
NORMSDIST ~ NORM.S.DIST
NORMSINV ~ NORM.S.INV
PEARSON ~ CORREL
PERCENTILE ~ PERCENTILE.INC
PERCENTILE.EXC(array, k) | Returns the k-th percentile, with k strictly between 0 and 1.
PERCENTILE.INC(array, k) | Returns the k-th percentile, with k from 0 to 1 inclusive.
PERCENTRANK ~ PERCENTRANK.INC
PERCENTRANK.EXC(array, x, [significance]) | Returns the rank of x as a fraction, excluding the end values.
PERCENTRANK.INC(array, x, [significance]) | Returns the rank of x as a fraction from 0 to 1.
PERMUT(n, k) | Counts the ordered ways to pick k items from n.
PERMUTATIONA(n, k) | Counts the ordered ways to pick k items from n, allowing repeats.
PHI(x) | Returns the standard normal density at x.
POISSON ~ POISSON.DIST
POISSON.DIST(x, mean, cumulative) | Returns the Poisson distribution.
POISSONDIST ~ POISSON.DIST
PROB(x_range, prob_range, lower_limit, [upper_limit]) | Returns the probability that a value lies between two limits.
QUARTILE ~ QUARTILE.INC
QUARTILE.EXC(array, quart) | Returns a quartile (1 to 3), excluding the end values.
QUARTILE.INC(array, quart) | Returns a quartile (0 to 4), including the end values.
RANK ~ RANK.EQ
RANK.AVG(number, ref, [order]) | Returns the rank of a number in a list; ties get the average rank.
RANK.EQ(number, ref, [order]) | Returns the rank of a number in a list; ties get the top rank.
RSQ(known_ys, known_xs) | Returns the squared correlation coefficient of the best-fit line.
SKEW(number1, [number2], ...) | Returns the skewness (asymmetry) of a sample.
SKEW.P(number1, [number2], ...) | Returns the skewness of a whole population.
SKEWP ~ SKEW.P
SLOPE(known_ys, known_xs) | Returns the slope of the best-fit line.
SMALL(array, k) | Returns the k-th smallest value in a data set.
STANDARDIZE(x, mean, standard_dev) | Returns the z-score of x for a mean and standard deviation.
STDEV ~ STDEV.S
STDEV.P(number1, [number2], ...) | Returns the standard deviation of a whole population.
STDEV.S(number1, [number2], ...) | Returns the standard deviation of a sample.
STDEVA(value1, [value2], ...) | Returns the sample standard deviation, counting text as 0 and TRUE as 1.
STDEVP ~ STDEV.P
STDEVPA(value1, [value2], ...) | Returns the population standard deviation, counting text as 0 and TRUE as 1.
STDEVS ~ STDEV.S
STEYX(known_ys, known_xs) | Returns the standard error of the predicted y values of a regression.
T.DIST(x, degrees_freedom, cumulative) | Returns the left-tailed Student t distribution.
T.DIST.2T(x, degrees_freedom) | Returns the two-tailed Student t distribution probability.
T.DIST.RT(x, degrees_freedom) | Returns the right-tailed Student t distribution probability.
T.INV(probability, degrees_freedom) | Returns the inverse of the left-tailed Student t distribution.
T.INV.2T(probability, degrees_freedom) | Returns the inverse of the two-tailed Student t distribution.
T.TEST(array1, array2, tails, type) | Returns the probability from a Student t test (type 1 paired, 2 equal, 3 unequal).
TDIST(x, degrees_freedom, tails) | Returns the Student t distribution probability for one or two tails.
TDIST2T ~ T.DIST.2T
TDISTRT ~ T.DIST.RT
TINV ~ T.INV.2T
TINV2T ~ T.INV.2T
TREND(known_ys, [known_xs], [new_xs], [const]) | Fits a straight line to the points and predicts y values on it.
TRIMMEAN(array, percent) | Returns the mean after cutting a fraction of the highest and lowest values.
TTEST ~ T.TEST
VAR ~ VAR.S
VAR.P(number1, [number2], ...) | Returns the variance of a whole population.
VAR.S(number1, [number2], ...) | Returns the variance of a sample.
VARA(value1, [value2], ...) | Returns the sample variance, counting text as 0 and TRUE as 1.
VARP ~ VAR.P
VARPA(value1, [value2], ...) | Returns the population variance, counting text as 0 and TRUE as 1.
VARS ~ VAR.S
WEIBULL ~ WEIBULL.DIST
WEIBULL.DIST(x, alpha, beta, cumulative) | Returns the Weibull distribution.
WEIBULLDIST ~ WEIBULL.DIST
Z.TEST(array, x, [sigma]) | Returns the one-tailed probability from a z test.
ZTEST ~ Z.TEST

@Logical
AND(logical1, [logical2], ...) | Returns TRUE when every argument is TRUE.
FALSE() | Returns the logical value FALSE.
IF(condition, value_if_true, [value_if_false]) | Returns one value when a condition is TRUE and another when it is not.
IFERROR(value, value_if_error) | Returns the value, or a fallback when the value is an error.
IFNA(value, value_if_na) | Returns the value, or a fallback when the value is #N/A.
IFS(condition1, value1, [condition2, value2], ...) | Returns the value for the first condition that is TRUE.
LET(name1, value1, [name2, value2], ..., calculation) | Names values inside a formula and returns the final calculation.
NOT(logical) | Reverses TRUE and FALSE.
OR(logical1, [logical2], ...) | Returns TRUE when any argument is TRUE.
SWITCH(expression, value1, result1, [value2, result2], ...) | Returns the result for the first matching value; an extra last argument is the default.
TRUE() | Returns the logical value TRUE.
XOR(logical1, [logical2], ...) | Returns TRUE when an odd number of arguments are TRUE.

@Text
ARRAYTOTEXT(array, [format]) | Writes an array as text; format 0 is short, format 1 is strict with braces.
CHAR(number) | Returns the character with the given code number.
CLEAN(text) | Removes non-printing characters from text.
CODE(text) | Returns the code number of the first character of text.
CONCAT(text1, [text2], ...) | Joins text from cells, ranges and values into one string.
CONCATENATE(text1, [text2], ...) | Joins several pieces of text into one string.
DOLLAR(number, [decimals]) | Formats a number as currency text.
EXACT(text1, text2) | Returns TRUE when two texts are identical, including letter case.
FIND(find_text, within_text, [start]) | Returns the position of text inside other text, matching letter case.
FIXED(number, [decimals], [no_commas]) | Formats a number as text with a fixed number of decimals.
LEFT(text, [count]) | Returns the first characters of text.
LEN(text) | Returns the number of characters in text.
LOWER(text) | Converts text to lower case.
MID(text, start, count) | Returns characters from the middle of text.
NUMBERVALUE(text, [decimal_separator], [group_separator]) | Converts text to a number using the given separators.
PROPER(text) | Capitalizes the first letter of each word.
REGEXEXTRACT(text, pattern, [return_mode], [case_sensitivity]) | Returns the first part of text that matches a regular expression.
REGEXREPLACE(text, pattern, replacement, [occurrence], [case_sensitivity]) | Replaces text that matches a regular expression.
REGEXTEST(text, pattern, [case_sensitivity]) | Returns TRUE when text matches a regular expression.
REPLACE(text, start, count, new_text) | Replaces part of text, given by position and length.
REPT(text, count) | Repeats text a number of times.
RIGHT(text, [count]) | Returns the last characters of text.
SEARCH(find_text, within_text, [start]) | Returns the position of text inside other text, ignoring letter case.
SPLIT(text, index) | Splits text at spaces and returns the piece at a zero-based position.
SUBSTITUTE(text, old_text, new_text, [instance]) | Replaces occurrences of old text with new text.
T(value) | Returns the value if it is text, otherwise empty text.
TEXT(value, format) | Formats a number or date as text using a format code.
TEXTAFTER(text, delimiter, [instance_num], [match_mode], [match_end], [if_not_found]) | Returns the text after a delimiter.
TEXTBEFORE(text, delimiter, [instance_num], [match_mode], [match_end], [if_not_found]) | Returns the text before a delimiter.
TEXTJOIN(delimiter, ignore_empty, text1, [text2], ...) | Joins text with a delimiter between the pieces.
TRIM(text) | Removes extra spaces, leaving single spaces between words.
UNICHAR(number) | Returns the Unicode character for a code point.
UNICODE(text) | Returns the Unicode code point of the first character of text.
UPPER(text) | Converts text to upper case.
VALUE(text) | Converts text that looks like a number to a number.
VALUETOTEXT(value, [format]) | Writes a value as text; format 1 puts text values in quotes.

@Date & time
DATE(year, month, day) | Builds a date from a year, month and day.
DATEDIF(start_date, end_date, unit) | Returns the gap between two dates in years ("Y"), months ("M") or days ("D").
DATEVALUE(text) | Converts date text to a date number.
DAY(date) | Returns the day of the month of a date.
DAYS(end_date, start_date) | Returns the number of days from the start date to the end date.
DAYS360(start_date, end_date, [method]) | Returns the days between dates on a 360-day year (twelve 30-day months).
EDATE(start_date, months) | Returns the date a number of months before or after a date.
EOMONTH(start_date, months) | Returns the last day of the month, a number of months away.
HOUR(time) | Returns the hour of a time, 0 to 23.
INTERVAL(seconds) | Writes a number of seconds as an ISO 8601 duration, like PT1H30M.
ISOWEEKNUM(date) | Returns the ISO week number of a date.
MINUTE(time) | Returns the minute of a time, 0 to 59.
MONTH(date) | Returns the month of a date, 1 to 12.
NETWORKDAYS(start_date, end_date, [holidays]) | Counts the working days between two dates (weekends and holidays excluded).
NETWORKDAYS.INTL(start_date, end_date, [weekend], [holidays]) | Counts the working days between two dates, with a custom weekend.
NOW() | Returns the current date and time; changes on every recalculation.
SECOND(time) | Returns the second of a time, 0 to 59.
TIME(hour, minute, second) | Builds a time of day from hour, minute and second.
TIMEVALUE(text) | Converts time text to a fraction of a day.
TODAY() | Returns the current date; changes on every recalculation.
WEEKDAY(date, [type]) | Returns the day of the week of a date as a number.
WEEKNUM(date, [type]) | Returns the week number of a date within its year.
WORKDAY(start_date, days, [holidays]) | Returns the date a number of working days away.
WORKDAY.INTL(start_date, days, [weekend], [holidays]) | Returns the date a number of working days away, with a custom weekend.
YEAR(date) | Returns the year of a date.
YEARFRAC(start_date, end_date, [basis]) | Returns the part of a year between two dates.

@Lookup & reference
ADDRESS(row, column, [abs_num], [a1_style], [sheet]) | Builds a cell address as text from a row and column number.
CHOOSE(index, value1, [value2], ...) | Returns the value at a position in the list of values.
COLUMN([cell]) | Returns the column number of a cell (the current cell when omitted).
COLUMNS(range) | Returns the number of columns in a range.
FORMULATEXT(cell) | Returns the formula of a cell as text.
HLOOKUP(lookup_value, table, row_index, [sorted]) | Looks across the top row of a table and returns a value from a row below.
HYPERLINK(url, [label]) | Makes a clickable link to a web address, with optional display text.
INDEX(range, row, [column]) | Returns the cell at a row and column position inside a range.
LOOKUP(lookup_value, lookup_range, [result_range]) | Finds a value in a sorted row or column and returns the matching result.
MATCH(lookup_value, range, [match_type]) | Returns the position of a value inside a row or column.
OFFSET(reference, rows, cols, [height], [width]) | Returns a reference shifted from a start cell by rows and columns.
ROW([cell]) | Returns the row number of a cell (the current cell when omitted).
ROWS(range) | Returns the number of rows in a range.
VLOOKUP(lookup_value, table, col_index, [sorted]) | Looks down the first column of a table and returns a value from a column across.
XLOOKUP(lookup_value, lookup_range, return_range, [if_not_found], [match_mode], [search_mode]) | Finds a value in one range and returns the matching entry from another.
XMATCH(lookup_value, lookup_range, [match_mode], [search_mode]) | Returns the position of a value in a row or column, with flexible matching.

@Financial
ACCRINTM(issue, settlement, rate, [par], [basis]) | Returns the interest accrued by a security that pays at maturity.
CUMIPMT(rate, nper, pv, start_period, end_period, type) | Returns the interest paid on a loan between two periods.
CUMPRINC(rate, nper, pv, start_period, end_period, type) | Returns the principal paid on a loan between two periods.
DB(cost, salvage, life, period, [month]) | Returns an asset's depreciation for a period, by the fixed-declining-balance method.
DDB(cost, salvage, life, period, [factor]) | Returns an asset's depreciation for a period, by the double-declining-balance method.
DISC(settlement, maturity, price, redemption, [basis]) | Returns the discount rate of a security.
DOLLARDE(fractional_dollar, fraction) | Converts a price written as a fraction (1.02 = 1 and 2/16) to a decimal.
DOLLARFR(decimal_dollar, fraction) | Converts a decimal price to a price written as a fraction.
EFFECT(nominal_rate, periods) | Returns the effective yearly interest rate from a nominal rate.
FV(rate, nper, pmt, [pv], [type]) | Returns the future value of an investment with regular payments.
FVSCHEDULE(principal, schedule) | Returns the future value of a principal after a series of interest rates.
INTRATE(settlement, maturity, investment, redemption, [basis]) | Returns the interest rate of a fully invested security.
IPMT(rate, period, nper, pv, [fv], [type]) | Returns the interest part of a loan payment for one period.
IRR(values, [guess]) | Returns the internal rate of return of regular cash flows.
ISPMT(rate, period, nper, pv) | Returns the interest paid in a period of a loan with even principal payments.
MIRR(values, finance_rate, reinvest_rate) | Returns the modified internal rate of return of cash flows.
NOMINAL(effective_rate, periods) | Returns the nominal yearly interest rate from an effective rate.
NPER(rate, pmt, pv, [fv], [type]) | Returns the number of payment periods of an investment or loan.
NPV(rate, value1, [value2], ...) | Returns the net present value of cash flows at a discount rate.
PDURATION(rate, pv, fv) | Returns the periods an investment needs to reach a value.
PMT(rate, nper, pv, [fv], [type]) | Returns the regular payment of a loan.
PPMT(rate, period, nper, pv, [fv], [type]) | Returns the principal part of a loan payment for one period.
PRICEDISC(settlement, maturity, discount, redemption, [basis]) | Returns the price of a discounted security per 100 of face value.
PV(rate, nper, pmt, [fv], [type]) | Returns the present value of an investment with regular payments.
RATE(nper, pmt, pv, [fv], [type], [guess]) | Returns the interest rate per period of a loan or investment.
RECEIVED(settlement, maturity, investment, discount, [basis]) | Returns the amount received at maturity of a fully invested security.
RRI(nper, pv, fv) | Returns the equivalent interest rate for an investment's growth.
SLN(cost, salvage, life) | Returns an asset's straight-line depreciation for one period.
SYD(cost, salvage, life, period) | Returns an asset's sum-of-years-digits depreciation for a period.
TBILLEQ(settlement, maturity, discount) | Returns the bond-equivalent yield of a treasury bill.
TBILLPRICE(settlement, maturity, discount) | Returns the price of a treasury bill per 100 of face value.
TBILLYIELD(settlement, maturity, price) | Returns the yield of a treasury bill.
VDB(cost, salvage, life, start_period, end_period, [factor], [no_switch]) | Returns depreciation between two periods by a variable declining balance.
XIRR(values, dates, [guess]) | Returns the internal rate of return of cash flows on specific dates.
XNPV(rate, values, dates) | Returns the net present value of cash flows on specific dates.
YIELDDISC(settlement, maturity, price, redemption, [basis]) | Returns the yearly yield of a discounted security.

@Information
ERROR.TYPE(value) | Returns the number of an error value (#N/A is 7); #N/A when not an error.
ISBLANK(value) | Returns TRUE when the cell is empty.
ISERR(value) | Returns TRUE for any error except #N/A.
ISERROR(value) | Returns TRUE for any error value.
ISEVEN(number) | Returns TRUE when a number is even.
ISFORMULA(cell) | Returns TRUE when the cell holds a formula.
ISLOGICAL(value) | Returns TRUE when the value is TRUE or FALSE.
ISNA(value) | Returns TRUE when the value is the error #N/A.
ISNONTEXT(value) | Returns TRUE when the value is not text.
ISNUMBER(value) | Returns TRUE when the value is a number.
ISODD(number) | Returns TRUE when a number is odd.
ISREF(value) | Returns TRUE when the value is a cell reference.
ISTEXT(value) | Returns TRUE when the value is text.
N(value) | Converts a value to a number (text becomes 0, TRUE becomes 1).
NA() | Returns the error value #N/A.
SHEET([value]) | Returns the number of a sheet.
SHEETS([reference]) | Returns the number of sheets in a reference (all sheets when omitted).
TYPE(value) | Returns the kind of a value: 1 number, 2 text, 4 logical, 16 error, 64 array.
VERSION() | Returns the version text of the calculation engine.

@Engineering
BESSELI(x, n) | Returns the modified Bessel function I of order n.
BESSELJ(x, n) | Returns the Bessel function J of order n.
BESSELK(x, n) | Returns the modified Bessel function K of order n.
BESSELY(x, n) | Returns the Bessel function Y of order n.
BIN2DEC(number) | Converts a binary number to decimal.
BIN2HEX(number, [places]) | Converts a binary number to hexadecimal.
BIN2OCT(number, [places]) | Converts a binary number to octal.
BITAND(number1, number2) | Returns the bitwise AND of two numbers.
BITLSHIFT(number, shift) | Shifts the bits of a number left.
BITOR(number1, number2) | Returns the bitwise OR of two numbers.
BITRSHIFT(number, shift) | Shifts the bits of a number right.
BITXOR(number1, number2) | Returns the bitwise exclusive OR of two numbers.
COMPLEX(real, imaginary, [suffix]) | Builds a complex number from real and imaginary parts.
CONVERT(number, from_unit, to_unit) | Converts a number between units of measure.
DEC2BIN(number, [places]) | Converts a decimal number to binary.
DEC2HEX(number, [places]) | Converts a decimal number to hexadecimal.
DEC2OCT(number, [places]) | Converts a decimal number to octal.
DELTA(number1, [number2]) | Returns 1 when two numbers are equal, otherwise 0.
ERF(lower_limit, [upper_limit]) | Returns the error function integrated between two limits.
ERF.PRECISE(x) | Returns the error function of x.
ERFC(x) | Returns the complementary error function of x.
ERFC.PRECISE(x) | Returns the complementary error function of x.
GESTEP(number, [step]) | Returns 1 when a number is at least the step, otherwise 0.
HEX2BIN(number, [places]) | Converts a hexadecimal number to binary.
HEX2DEC(number) | Converts a hexadecimal number to decimal.
HEX2OCT(number, [places]) | Converts a hexadecimal number to octal.
IMABS(inumber) | Returns the absolute value (modulus) of a complex number.
IMAGINARY(inumber) | Returns the imaginary part of a complex number.
IMARGUMENT(inumber) | Returns the angle of a complex number, in radians.
IMCONJUGATE(inumber) | Returns the complex conjugate of a complex number.
IMCOS(inumber) | Returns the cosine of a complex number.
IMCOSH(inumber) | Returns the hyperbolic cosine of a complex number.
IMCOT(inumber) | Returns the cotangent of a complex number.
IMCSC(inumber) | Returns the cosecant of a complex number.
IMCSCH(inumber) | Returns the hyperbolic cosecant of a complex number.
IMDIV(inumber1, inumber2) | Divides one complex number by another.
IMEXP(inumber) | Returns e raised to a complex power.
IMLN(inumber) | Returns the natural logarithm of a complex number.
IMLOG10(inumber) | Returns the base-10 logarithm of a complex number.
IMLOG2(inumber) | Returns the base-2 logarithm of a complex number.
IMPOWER(inumber, power) | Raises a complex number to a power.
IMPRODUCT(inumber1, [inumber2], ...) | Multiplies complex numbers.
IMREAL(inumber) | Returns the real part of a complex number.
IMSEC(inumber) | Returns the secant of a complex number.
IMSECH(inumber) | Returns the hyperbolic secant of a complex number.
IMSIN(inumber) | Returns the sine of a complex number.
IMSINH(inumber) | Returns the hyperbolic sine of a complex number.
IMSQRT(inumber) | Returns the square root of a complex number.
IMSUB(inumber1, inumber2) | Subtracts one complex number from another.
IMSUM(inumber1, [inumber2], ...) | Adds complex numbers.
IMTAN(inumber) | Returns the tangent of a complex number.
ISBINARY(value) | Returns TRUE when the text is a valid binary number.
OCT2BIN(number, [places]) | Converts an octal number to binary.
OCT2DEC(number) | Converts an octal number to decimal.
OCT2HEX(number, [places]) | Converts an octal number to hexadecimal.

@Array
ARRAY_CONSTRAIN(array, rows, columns) | Cuts an array down to at most the given number of rows and columns.
ARRAYFORMULA(formula) | Evaluates a formula over whole ranges and returns the resulting array.
CHOOSECOLS(array, col_num1, [col_num2], ...) | Returns the chosen columns of an array.
CHOOSEROWS(array, row_num1, [row_num2], ...) | Returns the chosen rows of an array.
DROP(array, [rows], [columns]) | Removes rows or columns from the start or end of an array.
EXPAND(array, [rows], [columns], [pad_with]) | Enlarges an array to a size, filling new cells with a value.
FILTER(array, condition1, [condition2], ...) | Returns the rows of an array that meet the conditions.
HSTACK(array1, [array2], ...) | Joins arrays side by side.
MAXPOOL(range, window_size, [stride]) | Slides a square window over a range and keeps the maximum of each window.
MEDIANPOOL(range, window_size, [stride]) | Slides a square window over a range and keeps the median of each window.
MDETERM(array) | Returns the determinant of a square matrix.
MINVERSE(array) | Returns the inverse of a square matrix.
MMULT(array1, array2) | Returns the matrix product of two arrays.
MUNIT(dimension) | Returns an identity matrix of the given size.
RANDARRAY([rows], [columns], [min], [max], [whole_number]) | Returns an array of random numbers; changes on every recalculation.
SEQUENCE(rows, [columns], [start], [step]) | Returns an array of consecutive numbers.
SORT(array, [sort_index], [sort_order], [by_column]) | Sorts the rows (or columns) of an array.
SORTBY(array, by_array1, [sort_order1], [by_array2, sort_order2], ...) | Sorts an array by the values of other arrays.
TAKE(array, [rows], [columns]) | Keeps rows or columns from the start or end of an array.
TOCOL(array, [ignore], [scan_by_column]) | Turns an array into a single column.
TOROW(array, [ignore], [scan_by_column]) | Turns an array into a single row.
TRANSPOSE(array) | Swaps the rows and columns of an array.
UNIQUE(array, [by_column], [exactly_once]) | Returns the distinct rows (or columns) of an array.
VSTACK(array1, [array2], ...) | Joins arrays one below the other.
WRAPCOLS(vector, wrap_count, [pad_with]) | Wraps a row or column into columns of a given height.
WRAPROWS(vector, wrap_count, [pad_with]) | Wraps a row or column into rows of a given width.

@Database
DAVERAGE(database, field, criteria) | Returns the mean of a field over the database rows that match the criteria.
DCOUNT(database, field, criteria) | Counts the numbers in a field over the matching database rows.
DCOUNTA(database, field, criteria) | Counts the non-empty cells in a field over the matching database rows.
DGET(database, field, criteria) | Returns the single value of a field in the matching database row.
DMAX(database, field, criteria) | Returns the largest value of a field over the matching database rows.
DMIN(database, field, criteria) | Returns the smallest value of a field over the matching database rows.
DPRODUCT(database, field, criteria) | Multiplies the values of a field over the matching database rows.
DSTDEV(database, field, criteria) | Returns the sample standard deviation of a field over the matching rows.
DSTDEVP(database, field, criteria) | Returns the population standard deviation of a field over the matching rows.
DSUM(database, field, criteria) | Adds up a field over the matching database rows.
DVAR(database, field, criteria) | Returns the sample variance of a field over the matching rows.
DVARP(database, field, criteria) | Returns the population variance of a field over the matching rows.

@Other
HF.ADD(number1, number2) | Operator function behind +: adds two numbers.
HF.CONCAT(text1, text2) | Operator function behind &: joins two texts.
HF.DIVIDE(number1, number2) | Operator function behind /: divides one number by another.
HF.EQ(value1, value2) | Operator function behind =: compares two values for equality.
HF.GT(value1, value2) | Operator function behind >: tests whether the first value is greater.
HF.GTE(value1, value2) | Operator function behind >=: tests whether the first value is greater or equal.
HF.LT(value1, value2) | Operator function behind <: tests whether the first value is smaller.
HF.LTE(value1, value2) | Operator function behind <=: tests whether the first value is smaller or equal.
HF.MINUS(number1, number2) | Operator function behind -: subtracts the second number from the first.
HF.MULTIPLY(number1, number2) | Operator function behind *: multiplies two numbers.
HF.NE(value1, value2) | Operator function behind <>: compares two values for inequality.
HF.POW(number1, number2) | Operator function behind ^: raises a number to a power.
HF.UMINUS(number) | Operator function behind unary minus: flips the sign of a number.
HF.UNARY_PERCENT(number) | Operator function behind the % sign: divides a number by 100.
HF.UPLUS(number) | Operator function behind unary plus: returns the number unchanged.
`;

/**
 * Pure function. Parse the documentation table into `{NAME: {category, sig, desc}}`. Throws on a malformed line, an
 * unknown category, a duplicate name or an alias whose target is missing, so a bad table cannot load silently.
 *
 * @param {string} table - Lines of `NAME(args) | description` or `NAME ~ TARGET [| description]` under `@Category` headers
 * @returns {Object<string, {category: string, sig: string, desc: string}>}
 *
 * @example parseTable("@Math\nABS(number) | Absolute value.") // {ABS: {category: "Math", sig: "ABS(number)", desc: "Absolute value."}}
 * @example parseTable("@Math\nSQRT(number) | Root.\nSQRT2 ~ SQRT").SQRT2 // {category: "Math", sig: "SQRT2(number)", desc: "Older name for SQRT; same arguments and result."}
 */
export function parseTable(table) {
  const docs = {};
  const aliases = [];
  let category = null;
  for (const raw of table.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith(CATEGORY_MARK)) {
      category = line.slice(CATEGORY_MARK.length);
      if (!FUNCTION_CATEGORIES.includes(category)) throw new Error(`function-docs: unknown category "${category}"`);
      continue;
    }
    if (category === null) throw new Error(`function-docs: line before any category: ${line}`);
    const [left, ...rest] = line.split(" | ");
    const desc = rest.join(" | ");
    const alias = new RegExp(`^(${IDENTIFIER.source})\\s*${ALIAS_MARK}\\s*(${IDENTIFIER.source})$`).exec(left);
    const call = new RegExp(`^(${IDENTIFIER.source})\\(.*\\)$`).exec(left);
    if (!alias && !call) throw new Error(`function-docs: cannot parse line: ${line}`);
    const name = (alias ?? call)[1];
    if (name !== name.toUpperCase()) throw new Error(`function-docs: name must be upper case: ${name}`);
    if (name in docs) throw new Error(`function-docs: duplicate entry ${name}`);
    if (alias) aliases.push({name, target: alias[2], category, desc});
    else if (!desc) throw new Error(`function-docs: no description for ${name}`);
    else docs[name] = {category, sig: left, desc};
  }
  for (const {name, target, category, desc} of aliases) {
    if (name in docs) throw new Error(`function-docs: duplicate entry ${name}`);
    const base = docs[target];
    if (!base) throw new Error(`function-docs: ${name} is an alias of ${target}, which has no signature entry`);
    docs[name] = {category, sig: name + base.sig.slice(target.length), desc: desc || `Older name for ${target}; same arguments and result.`};
  }
  return docs;
}

/** Documentation of every function the engine knows: `{NAME: {category, sig, desc}}`. */
export const FUNCTION_DOCS = parseTable(TABLE);

const SORTED_NAMES = Object.keys(FUNCTION_DOCS).sort();

/**
 * Pure function. The `{name, sig, desc, category}` record of one documented function.
 *
 * @param {string} name - Upper-case function name
 * @returns {{name: string, sig: string, desc: string, category: string}}
 *
 * @example docRecord("ABS") // {name: "ABS", sig: "ABS(number)", desc: "Returns the absolute value of a number.", category: "Math"}
 */
const docRecord = (name) => ({name, ...FUNCTION_DOCS[name]});

/**
 * Pure function. Functions whose names start with the prefix (case-insensitive), best first: the exact name, then the
 * names that start with the prefix in alphabetical order, then, when fewer than 8 start with it, the names that only
 * contain it (alphabetical).
 *
 * @param {string} prefix - Text typed so far, e.g. "sum"
 * @param {number} [limit] - Return at most this many; all matches when omitted
 * @returns {Array<{name: string, sig: string, desc: string, category: string}>}
 *
 * @example suggestFunctions("sumi").map(f => f.name) // ["SUMIF", "SUMIFS"]
 * @example suggestFunctions("SUM", 3).map(f => f.name) // ["SUM", "SUMIF", "SUMIFS"]
 * @example suggestFunctions("LOOKUP").map(f => f.name) // ["LOOKUP", "HLOOKUP", "VLOOKUP", "XLOOKUP"]
 */
export function suggestFunctions(prefix, limit) {
  const wanted = prefix.toUpperCase();
  const starts = SORTED_NAMES.filter((n) => n.startsWith(wanted) && n !== wanted);
  const exact = wanted in FUNCTION_DOCS ? [wanted] : [];
  const contains = wanted && starts.length + exact.length < MIN_PREFIX_MATCHES
    ? SORTED_NAMES.filter((n) => !n.startsWith(wanted) && n.includes(wanted))
    : [];
  const names = [...exact, ...starts, ...contains];
  return (limit === undefined ? names : names.slice(0, limit)).map(docRecord);
}

/**
 * Pure function. Scan formula text up to a caret and report the innermost function call the caret is inside.
 * Parentheses and commas inside "string literals" and 'quoted sheet names' are ignored, as are commas inside
 * {array constants} and inside plain grouping parentheses.
 *
 * @param {string} formula - Formula text, with or without the leading "="
 * @param {number} caret - Caret position, 0 to formula.length (a caret just after a ")" is outside that call)
 * @returns {{name: string, argIndex: number, start: number, end: number} | null} name is upper case; argIndex is the
 *   0-based argument the caret is in; start is the index of the name's first letter; end is the index just after the
 *   call's closing ")" (formula.length when the call is not closed yet). null when the caret is in no call.
 *
 * @example activeCall('=IF(SUM(A1:A3)>1,"a,b", VLOOKUP(', 32) // {name: "VLOOKUP", argIndex: 0, start: 24, end: 32}
 * @example activeCall("=SUM(1, 2, 3)", 10) // {name: "SUM", argIndex: 2, start: 1, end: 13}
 * @example activeCall("=(1+2)*3", 4) // null
 */
export function activeCall(formula, caret) {
  if (!Number.isInteger(caret) || caret < 0 || caret > formula.length) throw new RangeError(`activeCall: caret ${caret} is outside 0..${formula.length}`);
  const frames = [];  // open "(", "{": {name: string | null (null: not a call), start, argIndex}
  let quote = null;  // the open quote character, '"' or "'"
  let found = null;  // {frame, argIndex} of the innermost call at the caret
  const innermostCall = () => [...frames].reverse().find((f) => f.name !== null);
  for (let i = 0; i <= formula.length; i++) {
    if (i === caret) {
      const frame = innermostCall();
      if (!frame) return null;
      found = {frame, argIndex: frame.argIndex};
    }
    if (i === formula.length) break;
    const ch = formula[i];
    if (quote) { if (ch === quote) quote = null; continue; }  // a doubled quote ("" or '') closes and reopens: still quoted
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") {
      const name = new RegExp(`(${IDENTIFIER.source})$`).exec(formula.slice(0, i));
      frames.push({name: name ? name[1].toUpperCase() : null, start: name ? i - name[1].length : i, argIndex: 0});
    } else if (ch === "{") frames.push({name: null, start: i, argIndex: 0, brace: true});
    else if (ch === ",") { if (frames.length && !frames.at(-1).brace && frames.at(-1).name !== null) frames.at(-1).argIndex++; }
    else if (ch === ")" || ch === "}") {
      const closed = frames.pop();
      if (found && closed === found.frame) return {name: closed.name, argIndex: found.argIndex, start: closed.start, end: i + 1};
    }
  }
  return found && {name: found.frame.name, argIndex: found.argIndex, start: found.frame.start, end: formula.length};
}

/**
 * Pure function. Split a function signature into pieces so the UI can bold the current argument. Only the argument
 * name is marked current (brackets, commas and spaces are not). With a trailing `...`, the last argument (or the last
 * bracketed group before the `...`) stays current for all later indexes, cycling through the group.
 *
 * @param {string} sig - Signature like "SUMIFS(sum_range, criteria_range1, criteria1, [criteria_range2, criteria2], ...)"
 * @param {number} argIndex - 0-based index of the argument being typed
 * @returns {Array<{text: string, current: boolean}>} pieces whose texts join back to sig; no piece is current when
 *   argIndex is past the last argument of a signature without `...`
 *
 * @example signatureParts("IF(condition, value_if_true, [value_if_false])", 1)
 *   // [{text: "IF(condition, ", current: false}, {text: "value_if_true", current: true}, {text: ", [value_if_false])", current: false}]
 * @example signatureParts("SUM(number1, [number2], ...)", 4).filter(p => p.current).map(p => p.text) // ["number2"]
 * @example signatureParts("SUMIFS(a, b, c, [d, e], ...)", 5).filter(p => p.current).map(p => p.text) // ["d"]
 */
export function signatureParts(sig, argIndex) {
  if (!Number.isInteger(argIndex) || argIndex < 0) throw new RangeError(`signatureParts: bad argIndex ${argIndex}`);
  const open = sig.indexOf("(");
  const close = sig.lastIndexOf(")");
  if (open < 0 || close < open) throw new Error(`signatureParts: not a signature: ${sig}`);
  const tokenPattern = new RegExp(`\\.\\.\\.|${IDENTIFIER.source}|\\[|\\]`, "g");
  const args = [];  // {start, end} of each argument name, in sig coordinates
  const groups = [];  // stack of open "[" : arrays of argument indexes inside
  let lastGroup = null;
  let repeats = false;
  for (const m of sig.slice(open + 1, close).matchAll(tokenPattern)) {
    const start = open + 1 + m.index;
    if (m[0] === "[") groups.push([]);
    else if (m[0] === "]") { lastGroup = groups.pop() ?? lastGroup; if (groups.length) groups.at(-1).push(...lastGroup); }
    else if (m[0] === "...") repeats = true;
    else { args.push({start, end: start + m[0].length}); groups.forEach((g) => g.push(args.length - 1)); }
  }
  const cycle = repeats ? (lastGroup?.length ? lastGroup : [args.length - 1]) : [];  // argument indexes that repeat
  const hit = args[repeats && argIndex >= args.length ? cycle[(argIndex - cycle[0]) % cycle.length] : argIndex];
  if (!hit) return [{text: sig, current: false}];
  return [[0, hit.start, false], [hit.start, hit.end, true], [hit.end, sig.length, false]]
    .map(([a, b, current]) => ({text: sig.slice(a, b), current}))
    .filter((piece) => piece.text);
}

/**
 * Pure function. The identifier being typed just before the caret (letters, digits, "." and "_"), for autocomplete.
 * Null when there is none, when it does not begin with a letter, when the caret is inside a "string" or 'quoted sheet
 * name', when it is part of a cell reference ("$B$2", "A1", "B2", also names that look like one such as "LOG10"), or
 * when it follows "!" (a sheet-qualified reference). The text after the caret is ignored; `end` is the caret.
 *
 * @param {string} formula - Formula text
 * @param {number} caret - Caret position, 0 to formula.length
 * @returns {{word: string, start: number, end: number} | null}
 *
 * @example wordAtCaret("=SUM(A1)+VLO", 12) // {word: "VLO", start: 9, end: 12}
 * @example wordAtCaret("=SUM(A1", 7) // null (A1 is a cell reference)
 * @example wordAtCaret('="SU', 5) // null (inside a string)
 */
export function wordAtCaret(formula, caret) {
  if (!Number.isInteger(caret) || caret < 0 || caret > formula.length) throw new RangeError(`wordAtCaret: caret ${caret} is outside 0..${formula.length}`);
  const before = formula.slice(0, caret);
  const run = /[A-Za-z0-9._]*$/.exec(before)[0];
  const start = caret - run.length;
  if (!/^[A-Za-z]/.test(run)) return null;
  if (/[$!]$/.test(before.slice(0, start))) return null;
  if (parseCell(run)) return null;
  if (insideQuotes(before.slice(0, start))) return null;
  return {word: run, start, end: caret};
}

/**
 * Pure function. Whether the end of the text is inside an unclosed "string" or 'quoted sheet name' (a doubled quote
 * inside counts as an escaped quote).
 *
 * @param {string} text - Formula text up to a position
 * @returns {boolean}
 *
 * @example insideQuotes('=IF(A1,"ab') // true
 * @example insideQuotes('=IF(A1,"ab",') // false
 * @example insideQuotes("='My sheet'!A1+") // false
 */
export function insideQuotes(text) {
  let quote = null;
  for (const ch of text) {
    if (quote) { if (ch === quote) quote = null; }
    else if (ch === '"' || ch === "'") quote = ch;
  }
  return quote !== null;
}
