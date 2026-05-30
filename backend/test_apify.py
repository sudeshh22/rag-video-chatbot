load_dotenv() 
import os 
from apify_client import ApifyClient 
client = ApifyClient(os.getenv('APIFY_API_TOKEN')) 
run = client.actor('apify/instagram-scraper').call(run_input={'directUrls': ['https://www.instagram.com/reel/C9J8KqMSmvl/'], 'resultsType': 'posts', 'resultsLimit': 1}) 
items = list(client.dataset(run['defaultDatasetId']).iterate_items()) 
print(items) 
