/*
  The offline "Information Sea": web pages Waddle Navigator shows, stored in /Web on every disk (edit them in
  Jotter). SITES gives each page its pretend address. All sites, names and texts are original.
*/

export const SITES = {
  "index.htm": "http://www.rookery.ice/",
  "market.htm": "http://www.fishmarket.ice/",
  "library.htm": "http://library.icefloe.org/",
  "weather.htm": "http://www.polarweather.ice/",
  "pip.htm": "http://members.floenet.ice/~pip/",
  "guestbook.htm": "http://members.floenet.ice/~pip/guestbook",
  "links.htm": "http://www.penguinring.ice/",
  "construction.htm": "http://www.igloo-builders.ice/",
};

const NAV = `<p align="center"><small>[ <a href="index.htm">Portal</a> | <a href="market.htm">Fish Market</a> | <a href="library.htm">Ice Library</a> | <a href="weather.htm">Weather</a> | <a href="links.htm">Webring</a> ]</small></p>`;

export const WEB_PAGES = {
  "index.htm": `<html><head><title>Rookery Portal - Your Window on the Information Sea</title></head>
<body bgcolor="#ffffff">
<table width="100%" cellpadding="6" cellspacing="0" bgcolor="#1a3a7a"><tr>
<td><font color="#ffffff" size="6" face="Georgia"><b><i>Rookery Portal</i></b></font><br><font color="#9fd0ff" size="2">your window on the Information Sea</font></td>
<td align="right"><form data-form="search"><input name="q" size="18" placeholder="Search the Sea"> <button type="submit">Search</button></form></td>
</tr></table>
<table width="100%" cellpadding="8" cellspacing="0"><tr valign="top">
<td width="65%">
<h2>Top Stories</h2>
<p><b>Record catch at the north shore.</b> Fishers report the biggest herring run in twenty winters. "We had to make three trips," said one very full penguin.</p>
<p><b>Iceberg spotted wearing a hat.</b> A large iceberg drifting past the colony appears to have a snowdrift shaped exactly like a top hat. Experts are delighted.</p>
<p><b>New computers arrive at the school.</b> Every classroom now has a computer with a colour screen. Pupils have already found the games. <a href="library.htm">Read more at the Ice Library</a>.</p>
<h2>Explore</h2>
<ul>
<li><a href="market.htm">The Fish Market</a> - fresh catch daily, best prices on the floe</li>
<li><a href="weather.htm">Polar Weather</a> - five-day forecast</li>
<li><a href="pip.htm">Pip's Home Page</a> - our member page of the week!</li>
<li><a href="links.htm">The Penguin Webring</a> - cool sites, all in a ring</li>
</ul>
</td>
<td width="35%" bgcolor="#e8f0ff">
<h3>Today's Weather</h3>
<p><font size="5">-18&deg;</font><br>Light snow, wind from the south.<br><a href="weather.htm">Full forecast</a></p>
<hr>
<h3>Poll</h3>
<p>Best fish?<br>Herring: 61%<br>Sardine: 27%<br>Krill (technically not a fish): 12%</p>
<hr>
<p align="center"><small>You are visitor number</small><br><tt><b>0 0 4 2 1 1</b></tt></p>
</td></tr></table>
<hr><p align="center"><small>Rookery Portal &copy; Rookery Systems. Best viewed with Waddle Navigator at 800x600.</small></p>
</body></html>`,

  "market.htm": `<html><head><title>The Fish Market</title></head>
<body bgcolor="#fff8e8">
<center><font size="6" color="#b03a10" face="Georgia"><b>~ The Fish Market ~</b></font><br><i>Fresh from the sea, every morning since 1971</i></center>
${NAV}
<p align="center"><blink><font color="#d00000"><b>SPECIAL OFFER: two sardines for the price of one!</b></font></blink></p>
<table align="center" border="1" cellpadding="6" cellspacing="0" width="80%">
<tr bgcolor="#f0c890"><th>Fish</th><th>Freshness</th><th>Price</th><th></th></tr>
<tr><td>Herring</td><td>caught this morning</td><td>3 shells</td><td><form data-form="basket"><button type="submit">Add to basket</button></form></td></tr>
<tr><td>Sardines (tin of 12)</td><td>very shiny</td><td>5 shells</td><td><form data-form="basket"><button type="submit">Add to basket</button></form></td></tr>
<tr><td>Krill (bucket)</td><td>wriggly</td><td>2 shells</td><td><form data-form="basket"><button type="submit">Add to basket</button></form></td></tr>
<tr><td>Silverfish</td><td>caught yesterday</td><td>4 shells</td><td><form data-form="basket"><button type="submit">Add to basket</button></form></td></tr>
<tr><td>Squid, small</td><td>suspiciously cheerful</td><td>6 shells</td><td><form data-form="basket"><button type="submit">Add to basket</button></form></td></tr>
</table>
<p align="center"><small>We do not take real money. Payment in shells, pebbles or good jokes.</small></p>
</body></html>`,

  "library.htm": `<html><head><title>The Ice Library</title></head>
<body bgcolor="#f4f0ff">
<h1><font face="Georgia" color="#3a2a7a">The Ice Library</font></h1>
<p><i>Every book on the floe, free to read.</i></p>
${NAV}
<h2>New this week</h2>
<dl>
<dt><b>The Penguin Who Could Not Slide</b></dt>
<dd>Little Ola could swim and dive and waddle, but whenever she lay on her belly on the ice, she simply stayed put. "Push off with your feet," said her mother. "Think slippery thoughts," said her grandfather. In the end it was a fish that taught her: she saw one, and before she knew it she was halfway down the hill...</dd>
<dt><b>A Field Guide to Icebergs</b></dt>
<dd>Chapter one: the tabular iceberg, flat as a table and older than your grandparents. Chapter two: the pinnacle iceberg, which looks like a castle and behaves like a cat - it will roll over whenever it likes.</dd>
<dt><b>Computing for Flippers</b></dt>
<dd>A friendly guide to your first computer. Learn to double-click, to drag a window by its title bar, and why you should always save your work before trying to beat your Crevasse record.</dd>
</dl>
<h2>Opening hours</h2>
<p>Always open. Please return books before the ice melts.</p>
</body></html>`,

  "weather.htm": `<html><head><title>Polar Weather - Five-day forecast</title></head>
<body bgcolor="#eaf6ff">
<center><h1><font color="#1a5a9a">Polar Weather</font></h1></center>
${NAV}
<table align="center" border="1" cellpadding="8" cellspacing="0" bgcolor="#ffffff">
<tr bgcolor="#9fd0ff"><th>Day</th><th>Sky</th><th>High</th><th>Low</th><th>Wind</th></tr>
<tr><td>Monday</td><td>Light snow</td><td>-12&deg;</td><td>-21&deg;</td><td>S 20</td></tr>
<tr><td>Tuesday</td><td>Blizzard (stay in and play Patience)</td><td>-15&deg;</td><td>-28&deg;</td><td>SE 65</td></tr>
<tr><td>Wednesday</td><td>Clearing</td><td>-10&deg;</td><td>-19&deg;</td><td>E 15</td></tr>
<tr><td>Thursday</td><td>Sunny, aurora at night</td><td>-8&deg;</td><td>-20&deg;</td><td>calm</td></tr>
<tr><td>Friday</td><td>Fog over the sea</td><td>-9&deg;</td><td>-17&deg;</td><td>W 10</td></tr>
</table>
<p align="center"><small>Forecasts are made by a committee of very serious penguins looking at the sky.</small></p>
</body></html>`,

  "pip.htm": `<html><head><title>~*~ Pip's Home Page ~*~</title></head>
<body bgcolor="#000033" text="#ffffff" link="#ffff66">
<center>
<marquee scrollamount="4"><font color="#66ffff" size="5"><b>*** Welcome to Pip's Home Page!!! ***</b></font></marquee>
<img src="/Pictures/Penguin Portrait.png" width="160" alt="Me!">
<p><font size="4">Hi! I'm <b>Pip</b>. I am 9 years old and I live on the big floe.</font></p>
<p><blink><font color="#ff66ff">NEW!</font></blink> I made a song! <a href="/Music/Krill Funk.tune">Click here to play my theme song</a></p>
<h3><font color="#ffcc33">Things I like</font></h3>
<ul><li>Crevasse (my best time on Beginner is 31 seconds)</li><li>Fish biscuits</li><li>Drawing in Doodle</li><li>My Grandma</li></ul>
<h3><font color="#ffcc33">My drawings</font></h3>
<img src="/Pictures/Fridge Drawing.png" width="200" alt="Me and Dad"> <img src="/Pictures/Island Map.png" width="200" alt="Map">
<p><a href="guestbook.htm">Sign my guestbook!!</a> | <a href="links.htm">My favourite links</a></p>
<p><img src="/Pictures/Aurora Night.png" width="120" alt="aurora"></p>
<p><font size="2">This page is best viewed with Waddle Navigator. You are visitor number <tt>000042</tt>.</font></p>
<p><a href="construction.htm"><font color="#ff9933">My games page is under construction!</font></a></p>
</center>
</body></html>`,

  "guestbook.htm": `<html><head><title>Pip's Guestbook</title></head>
<body bgcolor="#ffffee">
<center><h1><font color="#aa3300" face="Georgia">Pip's Guestbook</font></h1>
<p>Please write something nice! (No spam, Dad.)</p>
<form data-form="guestbook">
<table><tr><td>Your name:</td><td><input name="name" size="24" maxlength="40"></td></tr>
<tr><td>Message:</td><td><textarea name="message" rows="3" cols="30"></textarea></td></tr>
<tr><td></td><td><button type="submit">Sign the book</button></td></tr></table>
</form></center>
<hr>
<div class="entries">
<!--entries-->
<p><b>Grandma</b> wrote: <i>What a lovely page, Pip! I have bookmarked it. Is that the right word?</i></p>
<p><b>Ola</b> wrote: <i>cool song!!! see you at school</i></p>
</div>
<p align="center"><a href="pip.htm">Back to Pip's Home Page</a></p>
</body></html>`,

  "links.htm": `<html><head><title>The Penguin Webring</title></head>
<body bgcolor="#e8ffe8">
<center><h1><font color="#1a6a2a">The Penguin Webring</font></h1>
<p><a href="weather.htm">&lt;&lt; Previous site</a> | <a href="index.htm">Ring home</a> | <a href="market.htm">Next site &gt;&gt;</a></p></center>
<h3>Cool sites</h3>
<ul>
<li><a href="index.htm">Rookery Portal</a> - news and more</li>
<li><a href="pip.htm">Pip's Home Page</a> - drawings and a theme song</li>
<li><a href="library.htm">The Ice Library</a> - stories for long nights</li>
<li><a href="market.htm">The Fish Market</a> - dinner</li>
<li><a href="construction.htm">Igloo Builders Guild</a> - coming soon</li>
</ul>
</body></html>`,

  "construction.htm": `<html><head><title>Under Construction</title></head>
<body bgcolor="#ffffff">
<center>
<table border="0" cellpadding="10"><tr><td bgcolor="#ffcc00"><font size="6" color="#000000"><b>/!\\ UNDER CONSTRUCTION /!\\</b></font></td></tr></table>
<p><blink>Our penguins are hard at work on this page.</blink></p>
<p>Please come back after the thaw.</p>
<p><a href="index.htm">Go to the Rookery Portal</a></p>
</center>
</body></html>`,
};
